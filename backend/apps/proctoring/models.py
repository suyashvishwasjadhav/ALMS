import uuid
from django.db import models
from django.utils import timezone
from utils.base_models import UUIDModel, TimestampedModel


class ProctorSession(UUIDModel):
    """One student's complete proctored test session."""

    class SessionStatus(models.TextChoices):
        ACTIVE           = "active",           "Active"
        COMPLETED        = "completed",        "Completed"
        FORCE_TERMINATED = "force_terminated", "Force Terminated (Tab Switch)"
        CAMERA_DISABLED  = "camera_disabled",  "Terminated (Camera Disabled)"
        ERROR            = "error",            "Session Error"

    test_attempt = models.OneToOneField(
        "tests_module.TestAttempt",
        on_delete=models.CASCADE,
        related_name="proctor_session",
    )
    student = models.ForeignKey(
        "authentication.User",
        on_delete=models.CASCADE,
        related_name="proctor_sessions",
    )
    status = models.CharField(
        max_length=20,
        choices=SessionStatus.choices,
        default=SessionStatus.ACTIVE,
    )
    started_at = models.DateTimeField(default=timezone.now)
    ended_at   = models.DateTimeField(null=True, blank=True)

    # Calibration baseline stored after the 30-frame setup phase
    calibration_data = models.JSONField(default=dict)

    # Violation summary (denormalised for fast dashboard queries)
    total_violations    = models.PositiveIntegerField(default=0)
    critical_violations = models.PositiveIntegerField(default=0)
    high_violations     = models.PositiveIntegerField(default=0)
    medium_violations   = models.PositiveIntegerField(default=0)
    low_violations      = models.PositiveIntegerField(default=0)

    integrity_score = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True
    )
    tab_switch_count = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "alms_proctor_sessions"
        indexes = [
            models.Index(fields=["student", "-started_at"], name="idx_proctor_student_date"),
            models.Index(fields=["status"],                 name="idx_proctor_status"),
        ]

    def __str__(self):
        return f"ProctorSession({self.student.email}, {self.status})"

    def compute_integrity_score(self):
        deduction = (
            self.critical_violations * 15
            + self.high_violations   * 8
            + self.medium_violations * 4
            + self.low_violations    * 1
        )
        return max(0, 100 - deduction)


class ViolationEvent(UUIDModel):
    """A single proctoring violation detected during a session."""

    class ViolationType(models.TextChoices):
        NO_FACE        = "no_face",        "No Face Detected"
        MULTIPLE_FACES = "multiple_faces", "Multiple Faces Detected"
        LOOKING_AWAY   = "looking_away",   "Looking Away from Screen"
        TALKING        = "talking",        "Talking / Mouth Open Sustained"
        PHONE_DETECTED = "phone_detected", "Mobile Phone Detected"
        MOTION         = "motion",         "Excessive Physical Motion"
        AUDIO_KEYWORD  = "audio_keyword",  "Audio Keyword Match"
        FACE_SPOOF     = "face_spoof",     "Face Spoofing / Photo Detected"
        TAB_SWITCH     = "tab_switch",     "Browser Tab / Window Switch"
        NO_CAMERA      = "no_camera",      "Camera Disabled Mid-Test"
        NO_MIC         = "no_mic",         "Microphone Disabled Mid-Test"

    class Severity(models.TextChoices):
        CRITICAL = "critical", "Critical"
        HIGH     = "high",     "High"
        MEDIUM   = "medium",   "Medium"
        LOW      = "low",      "Low"

    SEVERITY_MAP = {
        "multiple_faces": "critical",
        "phone_detected": "critical",
        "face_spoof":     "critical",
        "no_camera":      "critical",
        "no_face":        "high",
        "audio_keyword":  "high",
        "tab_switch":     "high",
        "looking_away":   "medium",
        "talking":        "medium",
        "no_mic":         "medium",
        "motion":         "low",
    }

    COOLDOWN_MAP = {
        "no_face":        6,
        "multiple_faces": 5,
        "looking_away":   15,   # was 6 — longer cooldown reduces repeated gaze warnings
        "talking":        15,
        "phone_detected": 8,
        "motion":         20,   # was 12 — minor movements shouldn't re-trigger quickly
        "audio_keyword":  25,
        "face_spoof":     10,
        "tab_switch":     0,
        "no_camera":      0,
        "no_mic":         0,
    }

    DEDUCTION_WEIGHT = {
        "critical": 15,
        "high":     8,
        "medium":   4,
        "low":      1,
    }

    session        = models.ForeignKey(ProctorSession, on_delete=models.CASCADE, related_name="violations")
    violation_type = models.CharField(max_length=20, choices=ViolationType.choices)
    severity       = models.CharField(max_length=10, choices=Severity.choices, default=Severity.MEDIUM)
    occurred_at    = models.DateTimeField(default=timezone.now)
    duration_seconds        = models.FloatField(null=True, blank=True)
    details                 = models.TextField(blank=True)
    screenshot_gcs_path     = models.CharField(max_length=1000, blank=True)
    screenshot_signed_url   = models.TextField(blank=True)

    class Meta:
        db_table = "alms_violation_events"
        ordering = ["occurred_at"]
        indexes = [
            models.Index(
                fields=["session", "violation_type", "occurred_at"],
                name="idx_violation_session_type",
            ),
        ]

    def __str__(self):
        return f"{self.violation_type} [{self.severity}] @ {self.occurred_at:%H:%M:%S}"


class AudioAnalysisLog(UUIDModel):
    """Stores transcription results of audio chunks (for audit/evidence)."""

    session          = models.ForeignKey(ProctorSession, on_delete=models.CASCADE, related_name="audio_logs")
    chunk_index      = models.PositiveIntegerField()
    transcript       = models.TextField(blank=True)
    matched_keywords = models.JSONField(default=list)
    was_flagged      = models.BooleanField(default=False)
    analysed_at      = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "alms_audio_analysis_logs"
        ordering = ["chunk_index"]
