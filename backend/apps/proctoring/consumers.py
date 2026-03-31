"""
WebSocket consumer for real-time AI proctoring.

Client → Server messages:
  { type: "frame",            data: "<base64 JPEG>" }
  { type: "audio",            data: "<base64 WAV/PCM>", sample_rate: 44100 }
  { type: "tab_switch" }
  { type: "camera_disabled" }
  { type: "mic_disabled" }
  { type: "heartbeat" }

Server → Client messages:
  { type: "calibration_progress",  percent: int }
  { type: "calibration_complete",  message: str }
  { type: "frame_status",          face_count: int, gaze: str }
  { type: "violation",             violation_type: str, severity: str,
                                   message: str, timestamp: str }
  { type: "warning",               message: str, tab_switch_count: int }
  { type: "force_submit",          reason: str }
  { type: "status",                message: str }
  { type: "error",                 message: str }
  { type: "session_ended",         integrity_score: float }
"""
import base64
import json
import logging
import time
from collections import defaultdict

import cv2
import numpy as np
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.db.models import F as models_F
from django.utils import timezone

from .engine import analyse_frame, calibrate_baseline, load_models
from .audio_analysis import transcribe_audio_chunk, check_keyword_match

logger = logging.getLogger(__name__)

CALIBRATION_FRAMES      = 30
TAB_SWITCH_FORCE_LIMIT  = 3
TALKING_FRAME_THRESHOLD = 8   # was 3 — require more mouth-open frames before flagging


class ProctorConsumer(AsyncWebsocketConsumer):

    # ── Lifecycle ─────────────────────────────────────────────────────────────

    async def connect(self):
        user = self.scope.get("user")
        if not user or not getattr(user, "is_authenticated", False):
            await self.close(code=4001)
            return
        if not getattr(user, "is_student", False):
            await self.close(code=4003)
            return

        session_id   = self.scope["url_route"]["kwargs"]["session_id"]
        self.session = await self._load_session(user, session_id)
        if not self.session:
            await self.close(code=4004)
            return

        self.user       = user
        self.session_id = session_id

        self.frame_index       = 0
        self.audio_chunk_index = 0

        self.calibration_frames = []
        self.calibration_data   = {}
        self.is_calibrated      = False

        self.last_violation_time: dict = defaultdict(float)
        self.mouth_open_counter    = 0
        self.tab_switch_count      = 0
        self.consecutive_gaze_away = 0   # track for engine's multi-frame gaze confirm

        self.question_texts = await self._load_question_texts()

        try:
            if not load_models():
                logger.error("Proctor: load_models() failed (missing CV files?)")
                await self.close(code=4000)
                return
        except Exception as exc:
            logger.exception("Proctor: load_models() raised: %s", exc)
            await self.close(code=1011)
            return

        await self.accept()
        await self._send_status(
            "Proctoring session started. "
            "Please look directly at the camera for calibration."
        )

    async def disconnect(self, close_code):
        if hasattr(self, "session") and self.session:
            try:
                await self._finalise_session()
            except Exception as e:
                logger.error(f"Error finalising session on disconnect: {e}")

    # ── Incoming messages ─────────────────────────────────────────────────────

    async def receive(self, text_data=None, bytes_data=None):
        if not text_data:
            return
        try:
            data = json.loads(text_data)
        except json.JSONDecodeError:
            await self._send_error("Invalid JSON message.")
            return

        msg_type = data.get("type", "")

        if msg_type == "frame":
            await self._handle_frame(data)
        elif msg_type == "audio":
            await self._handle_audio(data)
        elif msg_type == "tab_switch":
            await self._handle_tab_switch()
        elif msg_type == "camera_disabled":
            await self._trigger_violation("no_camera", "Camera was disabled during the test.")
            await self.send(json.dumps({
                "type":   "force_submit",
                "reason": "Camera was disabled. The test has been automatically submitted.",
            }))
            await self._finalise_session()
        elif msg_type == "mic_disabled":
            await self._trigger_violation("no_mic", "Microphone was disabled during the test.")
        elif msg_type == "heartbeat":
            pass

    # ── Frame handling ────────────────────────────────────────────────────────

    async def _handle_frame(self, data: dict):
        b64 = data.get("data", "")
        if not b64:
            return

        try:
            img_bytes = base64.b64decode(b64)
            arr       = np.frombuffer(img_bytes, np.uint8)
            frame     = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            if frame is None:
                return
        except Exception as e:
            logger.debug(f"Frame decode error: {e}")
            return

        self.frame_index += 1

        # ── Calibration phase ─────────────────────────────────────────────────
        if not self.is_calibrated:
            self.calibration_frames.append(frame)
            pct = int(len(self.calibration_frames) / CALIBRATION_FRAMES * 100)
            await self.send(json.dumps({
                "type":    "calibration_progress",
                "percent": min(pct, 100),
            }))

            if len(self.calibration_frames) >= CALIBRATION_FRAMES:
                self.calibration_data = calibrate_baseline(self.calibration_frames)
                await self._save_calibration(self.calibration_data)
                self.is_calibrated      = True
                self.calibration_frames = []
                await self.send(json.dumps({
                    "type":    "calibration_complete",
                    "message": (
                        "Calibration complete. "
                        "The test is now being monitored. Good luck!"
                    ),
                }))
            return

        # ── Live analysis ─────────────────────────────────────────────────────
        result = analyse_frame(
            frame, self.calibration_data, self.frame_index,
            consecutive_gaze_away=self.consecutive_gaze_away,
        )
        # Update rolling gaze counter from engine result
        self.consecutive_gaze_away = result.get("consecutive_gaze_away", 0)

        if self.frame_index % 10 == 0:
            await self.send(json.dumps({
                "type":       "frame_status",
                "face_count": result["face_count"],
                "gaze":       result["gaze_direction"],
            }))

        # ── Talking state machine ─────────────────────────────────────────────
        if result["mouth_open"]:
            self.mouth_open_counter += 1
            if self.mouth_open_counter >= TALKING_FRAME_THRESHOLD:
                result["violations"].append("talking")
                self.mouth_open_counter = 0
        else:
            self.mouth_open_counter = max(0, self.mouth_open_counter - 1)

        # ── Process violations with cooldown ──────────────────────────────────
        now = time.monotonic()
        for vtype in result["violations"]:
            cooldown = self._get_cooldown(vtype)
            if now - self.last_violation_time[vtype] >= cooldown:
                self.last_violation_time[vtype] = now
                screenshot_b64 = (
                    b64 if self._get_severity(vtype) in ("critical", "high")
                    else None
                )
                await self._trigger_violation(
                    vtype,
                    details=self._violation_detail(result, vtype),
                    screenshot_b64=screenshot_b64,
                )

    # ── Audio handling ────────────────────────────────────────────────────────

    async def _handle_audio(self, data: dict):
        if not self.is_calibrated:
            return

        b64 = data.get("data", "")
        if not b64:
            return

        try:
            audio_bytes = base64.b64decode(b64)
        except Exception:
            return

        sample_rate = int(data.get("sample_rate", 44100))
        self.audio_chunk_index += 1

        transcript   = transcribe_audio_chunk(audio_bytes, sample_rate)
        match_result = check_keyword_match(transcript, self.question_texts, threshold=3)

        await self._save_audio_log(
            chunk_index = self.audio_chunk_index,
            transcript  = transcript,
            matched_kws = match_result["matched_keywords"],
            was_flagged = match_result["flagged"],
        )

        if match_result["flagged"]:
            detail = (
                f"Matched {match_result['overlap_count']} question keywords: "
                f"{', '.join(match_result['matched_keywords'][:5])}"
            )
            await self._trigger_violation("audio_keyword", details=detail)

    # ── Tab switch handling ───────────────────────────────────────────────────

    async def _handle_tab_switch(self):
        self.tab_switch_count += 1
        await self._trigger_violation(
            "tab_switch",
            details=f"Tab/window switch #{self.tab_switch_count}",
        )

        if self.tab_switch_count == 1:
            await self.send(json.dumps({
                "type":             "warning",
                "message": (
                    "Warning: Switching tabs or minimising the browser is not allowed. "
                    "This incident has been recorded."
                ),
                "tab_switch_count": self.tab_switch_count,
            }))
        elif self.tab_switch_count >= TAB_SWITCH_FORCE_LIMIT:
            await self.send(json.dumps({
                "type":   "force_submit",
                "reason": (
                    f"You have switched tabs {self.tab_switch_count} times. "
                    "The test has been automatically submitted and your guide has been notified."
                ),
            }))
            await self._finalise_session(force_terminated=True)

    # ── Violation helper ──────────────────────────────────────────────────────

    async def _trigger_violation(
        self,
        violation_type: str,
        details: str = "",
        screenshot_b64: str = None,
    ):
        severity = self._get_severity(violation_type)
        event_id = await self._save_violation(violation_type, severity, details)

        if screenshot_b64 and event_id:
            from apps.proctoring.tasks import upload_evidence_screenshot_task
            upload_evidence_screenshot_task.delay(
                self.session_id, str(event_id), screenshot_b64, violation_type
            )

        await self.send(json.dumps({
            "type":           "violation",
            "violation_type": violation_type,
            "severity":       severity,
            "message":        self._violation_message(violation_type),
            "timestamp":      timezone.now().isoformat(),
        }))

    # ── Human-readable messages ───────────────────────────────────────────────

    def _violation_message(self, vtype: str) -> str:
        messages = {
            "no_face":        "You are not visible on camera. Please return to your seat.",
            "multiple_faces": "Multiple people detected in the frame. Only you should be present.",
            "looking_away":   "Please keep your eyes on the screen.",
            "talking":        "Talking detected. Please remain silent during the test.",
            "phone_detected": "A mobile phone was detected. Please remove it from view.",
            "motion":         "Excessive movement detected. Please remain still.",
            "audio_keyword":  "Audio matching test content was detected.",
            "face_spoof":     "Face verification failed. Liveness check did not pass.",
            "tab_switch":     "Browser tab or window switch detected.",
            "no_camera":      "Camera was disabled.",
            "no_mic":         "Microphone was disabled.",
        }
        return messages.get(vtype, "A proctoring violation was detected.")

    def _violation_detail(self, result: dict, vtype: str) -> str:
        if vtype == "looking_away":
            return f"Gaze direction: {result.get('gaze_direction', 'unknown')}"
        if vtype == "motion":
            return f"Motion score: {result.get('motion_score', 0):.0f} px²"
        if vtype == "face_spoof":
            return "YCrCb skin-tone analysis failed liveness check."
        return ""

    @staticmethod
    def _get_severity(vtype: str) -> str:
        from apps.proctoring.models import ViolationEvent
        return ViolationEvent.SEVERITY_MAP.get(vtype, "medium")

    @staticmethod
    def _get_cooldown(vtype: str) -> float:
        from apps.proctoring.models import ViolationEvent
        return float(ViolationEvent.COOLDOWN_MAP.get(vtype, 5))

    # ── Session finalisation ──────────────────────────────────────────────────

    async def _finalise_session(self, force_terminated: bool = False):
        from apps.proctoring.tasks import compute_session_integrity_task
        status = "force_terminated" if force_terminated else "completed"
        await self._close_session(status)
        compute_session_integrity_task.delay(self.session_id)

        await self.send(json.dumps({
            "type":    "session_ended",
            "message": "Your test session has been recorded and submitted.",
        }))

    # ── Database helpers (sync_to_async) ──────────────────────────────────────

    @database_sync_to_async
    def _load_session(self, user, session_id):
        from apps.proctoring.models import ProctorSession
        try:
            return ProctorSession.objects.select_related(
                "test_attempt__test"
            ).get(id=session_id, student=user, status="active")
        except ProctorSession.DoesNotExist:
            return None

    @database_sync_to_async
    def _load_question_texts(self) -> list:
        if not self.session:
            return []
        qs = self.session.test_attempt.test.questions.values_list("question_text", flat=True)
        return list(qs)

    @database_sync_to_async
    def _save_calibration(self, data: dict):
        from apps.proctoring.models import ProctorSession
        ProctorSession.objects.filter(id=self.session_id).update(calibration_data=data)

    @database_sync_to_async
    def _save_violation(self, vtype: str, severity: str, details: str):
        from apps.proctoring.models import ViolationEvent, ProctorSession
        event = ViolationEvent.objects.create(
            session_id     = self.session_id,
            violation_type = vtype,
            severity       = severity,
            details        = details,
        )
        ProctorSession.objects.filter(id=self.session_id).update(
            total_violations=models_F("total_violations") + 1
        )
        return event.id

    @database_sync_to_async
    def _save_audio_log(self, chunk_index, transcript, matched_kws, was_flagged):
        from apps.proctoring.models import AudioAnalysisLog
        AudioAnalysisLog.objects.create(
            session_id       = self.session_id,
            chunk_index      = chunk_index,
            transcript       = transcript,
            matched_keywords = matched_kws,
            was_flagged      = was_flagged,
        )

    @database_sync_to_async
    def _close_session(self, status: str):
        from apps.proctoring.models import ProctorSession
        ProctorSession.objects.filter(id=self.session_id).update(
            status   = status,
            ended_at = timezone.now(),
        )

    async def _send_status(self, message: str):
        await self.send(json.dumps({"type": "status", "message": message}))

    async def _send_error(self, message: str):
        await self.send(json.dumps({"type": "error", "message": message}))
