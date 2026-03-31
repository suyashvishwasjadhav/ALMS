"""
Core computer-vision proctoring engine.
All CV models are loaded once at module level (process-level singleton).
analyse_frame() is the single entry point — call it for every video frame.
"""
import logging
import os
import time
from pathlib import Path
from typing import Optional

import cv2
import numpy as np

logger = logging.getLogger(__name__)

# ─── Model paths ──────────────────────────────────────────────────────────────
# Default: backend/proctoring_models/ (relative to this file's grandparent)
_DEFAULT_MODELS = Path(__file__).resolve().parent.parent.parent / "proctoring_models"
MODELS_DIR = Path(os.environ.get("PROCTORING_MODELS_DIR", str(_DEFAULT_MODELS)))

FACE_PROTO   = str(MODELS_DIR / "deploy.prototxt")
FACE_MODEL   = str(MODELS_DIR / "res10_300x300_ssd_iter_140000.caffemodel")
DLIB_PRED    = str(MODELS_DIR / "shape_predictor_68_face_landmarks.dat")
YOLO_CFG     = str(MODELS_DIR / "yolov3.cfg")
YOLO_WEIGHTS = str(MODELS_DIR / "yolov3.weights")
YOLO_NAMES   = str(MODELS_DIR / "coco.names")

# ─── Constants ────────────────────────────────────────────────────────────────
FACE_CONF_THRESHOLD  = 0.65
YOLO_CONF_THRESHOLD  = 0.50
YOLO_NMS_THRESHOLD   = 0.40
PHONE_CLASS_ID       = 67
PERSON_CLASS_ID      = 0
# Wider gaze tolerance: uses ±0.28 from calibrated neutral (was 0.15 → too tight)
GAZE_DEVIATION       = 0.28
# Higher motion threshold to avoid false positives from minor head movement (was 5000)
MOTION_THRESHOLD     = 35000
# Mouth multiplier: how many times baseline before "talking" (was 2.5)
MOUTH_OPEN_MULTIPLIER = 3.5
SKIN_MIN_RATIO       = 0.08

LEFT_EYE    = list(range(36, 42))
RIGHT_EYE   = list(range(42, 48))
MOUTH_INNER = list(range(60, 68))

# ─── Module-level model singletons ────────────────────────────────────────────
_face_net:    Optional[cv2.dnn.Net] = None
_dlib_det     = None
_dlib_pred    = None
_yolo_net:    Optional[cv2.dnn.Net] = None
_yolo_layers: Optional[list]        = None
_coco_names:  Optional[list]        = None
_bg_sub = cv2.createBackgroundSubtractorMOG2(
    history=100, varThreshold=40, detectShadows=False
)
_models_loaded       = False
_dlib_available      = False
_yolo_available      = False


def load_models() -> bool:
    """
    Load all CV models into memory. Call once per worker process.
    Returns True on success, False if core model files are missing.
    Gracefully degrades: if dlib or YOLO files missing, those detectors are disabled.
    """
    global _face_net, _dlib_det, _dlib_pred
    global _yolo_net, _yolo_layers, _coco_names
    global _models_loaded, _dlib_available, _yolo_available

    if _models_loaded:
        return True

    # ── ResNet-10 face detector (required) ────────────────────────────────────
    if not Path(FACE_PROTO).exists() or not Path(FACE_MODEL).exists():
        logger.error(
            f"Face detector models missing at {MODELS_DIR}. "
            "Download deploy.prototxt and res10_300x300_ssd_iter_140000.caffemodel."
        )
        return False

    try:
        _face_net = cv2.dnn.readNetFromCaffe(FACE_PROTO, FACE_MODEL)
        logger.info("ResNet-10 face detector loaded.")
    except Exception as e:
        logger.error(f"Failed to load face detector: {e}")
        return False

    # ── Dlib landmark predictor (optional — graceful degradation) ─────────────
    if Path(DLIB_PRED).exists():
        try:
            import dlib
            _dlib_det  = dlib.get_frontal_face_detector()
            _dlib_pred = dlib.shape_predictor(DLIB_PRED)
            _dlib_available = True
            logger.info("Dlib 68-point landmark predictor loaded.")
        except Exception as e:
            logger.warning(f"Dlib unavailable: {e}. Gaze/mouth detection disabled.")
    else:
        logger.warning(
            f"shape_predictor_68_face_landmarks.dat not found at {MODELS_DIR}. "
            "Download from http://dlib.net/files/shape_predictor_68_face_landmarks.dat.bz2"
        )

    # ── YOLOv3 object detector (optional) ─────────────────────────────────────
    if Path(YOLO_CFG).exists() and Path(YOLO_WEIGHTS).exists() and Path(YOLO_NAMES).exists():
        try:
            _yolo_net = cv2.dnn.readNet(YOLO_WEIGHTS, YOLO_CFG)
            layer_names  = _yolo_net.getLayerNames()
            _yolo_layers = [
                layer_names[i - 1]
                for i in _yolo_net.getUnconnectedOutLayers().flatten()
            ]
            with open(YOLO_NAMES) as f:
                _coco_names = [c.strip() for c in f.readlines()]
            _yolo_available = True
            logger.info("YOLOv3 object detector loaded.")
        except Exception as e:
            logger.warning(f"YOLOv3 unavailable: {e}. Phone/extra-person detection disabled.")
    else:
        logger.warning(
            f"YOLOv3 weights/cfg not found at {MODELS_DIR}. "
            "Download yolov3.weights (237MB) from https://pjreddie.com/media/files/yolov3.weights"
        )

    _models_loaded = True
    logger.info(
        f"Proctoring engine ready — "
        f"Face: OK | Dlib: {'OK' if _dlib_available else 'DISABLED'} | "
        f"YOLO: {'OK' if _yolo_available else 'DISABLED'}"
    )
    return True


# ─── Public entry point ───────────────────────────────────────────────────────

def analyse_frame(
    frame_bgr: np.ndarray,
    calibration: dict,
    frame_index: int,
    consecutive_gaze_away: int = 0,
) -> dict:
    """
    Analyse one BGR video frame for all proctoring violations.

    Returns dict:
        {
          "violations":      list[str],
          "face_count":      int,
          "gaze_direction":  str,
          "mouth_open":      bool,
          "face_confidence": float,
          "phone_detected":  bool,
          "motion_score":    float,
          "is_spoof":        bool,
        }
    """
    if not _models_loaded:
        load_models()

    h, w = frame_bgr.shape[:2]
    # How many consecutive frames must look away before flagging (reduces flicker)
    GAZE_CONFIRM_FRAMES = 3

    result = {
        "violations":            [],
        "face_count":            0,
        "gaze_direction":        "unknown",
        "mouth_open":            False,
        "face_confidence":       0.0,
        "phone_detected":        False,
        "motion_score":          0.0,
        "is_spoof":              False,
        "consecutive_gaze_away": 0,
    }

    # ── 1. Face Detection (ResNet-10 SSD) ─────────────────────────────────────
    faces = _detect_faces(frame_bgr, w, h)
    result["face_count"] = len(faces)

    if len(faces) == 0:
        result["violations"].append("no_face")
        return result

    if len(faces) > 1:
        result["violations"].append("multiple_faces")
        faces = sorted(
            faces,
            key=lambda f: (f["x2"] - f["x1"]) * (f["y2"] - f["y1"]),
            reverse=True,
        )

    primary_face = faces[0]
    result["face_confidence"] = primary_face["confidence"]

    # ── 2. Dlib Landmark Analysis ─────────────────────────────────────────────
    if _dlib_available:
        gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
        try:
            import dlib
            dlib_rect = dlib.rectangle(
                primary_face["x1"], primary_face["y1"],
                primary_face["x2"], primary_face["y2"],
            )
            shape = _dlib_pred(gray, dlib_rect)
            pts   = [(shape.part(i).x, shape.part(i).y) for i in range(68)]

            neutral = float(calibration.get("neutral_gaze_ratio", 0.50))
            gaze = _estimate_gaze(pts, gray, neutral)
            result["gaze_direction"] = gaze
            if gaze in ("left", "right"):
                new_count = consecutive_gaze_away + 1
                result["consecutive_gaze_away"] = new_count
                # Only raise violation after GAZE_CONFIRM_FRAMES consecutive away frames
                if new_count >= GAZE_CONFIRM_FRAMES:
                    result["violations"].append("looking_away")
            else:
                result["consecutive_gaze_away"] = 0

            result["mouth_open"] = _is_mouth_open(pts, calibration)

            # Anti-spoofing on face ROI
            roi = frame_bgr[
                max(0, primary_face["y1"]):min(h, primary_face["y2"]),
                max(0, primary_face["x1"]):min(w, primary_face["x2"]),
            ]
            if roi.size > 0 and roi.shape[0] >= 20 and roi.shape[1] >= 20:
                is_spoof = _check_spoof(roi)
                result["is_spoof"] = is_spoof
                if is_spoof:
                    result["violations"].append("face_spoof")

        except Exception as e:
            logger.debug(f"Landmark analysis error (frame {frame_index}): {e}")

    # ── 3. Object Detection — every 3rd frame ─────────────────────────────────
    if _yolo_available and frame_index % 3 == 0:
        phone, extra_person = _detect_objects(frame_bgr, w, h)
        result["phone_detected"] = phone
        if phone:
            result["violations"].append("phone_detected")
        if extra_person and "multiple_faces" not in result["violations"]:
            result["violations"].append("multiple_faces")

    # ── 4. Motion Detection — every 3rd frame ─────────────────────────────────
    if frame_index % 3 == 0:
        motion = _detect_motion(frame_bgr)
        result["motion_score"] = motion
        if motion > MOTION_THRESHOLD:
            result["violations"].append("motion")

    return result


# ─── Calibration ──────────────────────────────────────────────────────────────

def calibrate_baseline(frames: list) -> dict:
    """
    Run 30 frames to establish the student's personal baseline values.
    Returns calibration dict stored in ProctorSession.calibration_data.
    """
    if not _models_loaded:
        load_models()

    mouth_dists  = []
    gaze_ratios  = []
    frames_used  = 0

    for frame in frames:
        h, w = frame.shape[:2]
        faces = _detect_faces(frame, w, h)
        if not faces:
            continue

        if not _dlib_available:
            frames_used += 1
            continue

        try:
            import dlib
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            face = faces[0]
            dlib_rect = dlib.rectangle(face["x1"], face["y1"], face["x2"], face["y2"])
            shape = _dlib_pred(gray, dlib_rect)
            pts   = [(shape.part(i).x, shape.part(i).y) for i in range(68)]

            dist = abs(pts[62][1] - pts[66][1])
            mouth_dists.append(dist)

            ratio = _raw_gaze_ratio(pts, gray)
            if ratio is not None:
                gaze_ratios.append(ratio)

            frames_used += 1
        except Exception:
            continue

    avg_mouth = float(np.mean(mouth_dists)) if mouth_dists else 5.0
    avg_gaze  = float(np.mean(gaze_ratios)) if gaze_ratios else 0.50

    logger.info(
        f"Calibration done: {frames_used} frames, "
        f"mouth_dist={avg_mouth:.2f}, gaze_centre={avg_gaze:.3f}"
    )
    return {
        "mouth_closed_dist":  avg_mouth,
        "neutral_gaze_ratio": avg_gaze,
        "frames_used":        frames_used,
    }


# ─── Private helpers ──────────────────────────────────────────────────────────

def _detect_faces(frame: np.ndarray, w: int, h: int) -> list:
    blob = cv2.dnn.blobFromImage(
        cv2.resize(frame, (300, 300)), 1.0, (300, 300), (104, 117, 123)
    )
    _face_net.setInput(blob)
    detections = _face_net.forward()
    faces = []
    for i in range(detections.shape[2]):
        conf = float(detections[0, 0, i, 2])
        if conf < FACE_CONF_THRESHOLD:
            continue
        box = detections[0, 0, i, 3:7] * np.array([w, h, w, h])
        x1, y1, x2, y2 = box.astype(int)
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)
        if x2 > x1 and y2 > y1:
            faces.append({"x1": x1, "y1": y1, "x2": x2, "y2": y2, "confidence": conf})
    return faces


def _raw_gaze_ratio(pts: list, gray: np.ndarray) -> Optional[float]:
    ratios = []
    for eye_pts_idx in [LEFT_EYE, RIGHT_EYE]:
        eye    = [pts[i] for i in eye_pts_idx]
        region = np.array(eye, dtype=np.int32)
        mask   = np.zeros_like(gray)
        cv2.fillPoly(mask, [region], 255)

        x_min = region[:, 0].min()
        x_max = region[:, 0].max()
        y_min = region[:, 1].min()
        y_max = region[:, 1].max()
        roi   = cv2.bitwise_and(gray, gray, mask=mask)[y_min:y_max, x_min:x_max]

        if roi.size == 0:
            continue

        _, thresh = cv2.threshold(roi, 55, 255, cv2.THRESH_BINARY_INV)
        cnts, _   = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cnts:
            continue

        cnt = max(cnts, key=cv2.contourArea)
        M   = cv2.moments(cnt)
        if M["m00"] == 0:
            continue

        cx    = int(M["m10"] / M["m00"])
        roi_w = roi.shape[1]
        if roi_w > 0:
            ratios.append(cx / roi_w)

    return float(np.mean(ratios)) if ratios else None


def _estimate_gaze(pts: list, gray: np.ndarray, neutral: float = 0.50) -> str:
    """
    neutral: calibrated gaze centre (from calibration_data["neutral_gaze_ratio"]).
    Falls back to 0.50 if not available.
    Only flags if the deviation from *personal* neutral exceeds GAZE_DEVIATION.
    """
    ratio = _raw_gaze_ratio(pts, gray)
    if ratio is None:
        return "unknown"
    if ratio < (neutral - GAZE_DEVIATION):
        return "left"
    elif ratio > (neutral + GAZE_DEVIATION):
        return "right"
    return "centre"


def _is_mouth_open(pts: list, calibration: dict) -> bool:
    baseline  = calibration.get("mouth_closed_dist", 5.0)
    upper_lip = pts[62]
    lower_lip = pts[66]
    dist      = abs(upper_lip[1] - lower_lip[1])
    return dist > (baseline * MOUTH_OPEN_MULTIPLIER)


def _check_spoof(face_roi: np.ndarray) -> bool:
    """
    YCrCb skin-tone histogram check.
    Real skin: Cr in [133,173], Cb in [77,127].
    If skin pixels < SKIN_MIN_RATIO of face area → likely a photo/screen.
    """
    try:
        ycrcb    = cv2.cvtColor(face_roi, cv2.COLOR_BGR2YCrCb)
        skin_mask = cv2.inRange(ycrcb, (0, 133, 77), (255, 173, 127))
        ratio    = np.sum(skin_mask > 0) / max(skin_mask.size, 1)
        return ratio < SKIN_MIN_RATIO
    except Exception:
        return False


def _detect_objects(frame: np.ndarray, w: int, h: int) -> tuple:
    blob = cv2.dnn.blobFromImage(frame, 1 / 255.0, (416, 416), swapRB=True, crop=False)
    _yolo_net.setInput(blob)
    outs = _yolo_net.forward(_yolo_layers)

    phone_boxes, person_boxes = [], []
    for out in outs:
        for det in out:
            scores = det[5:]
            cid    = int(np.argmax(scores))
            conf   = float(scores[cid])
            if conf < YOLO_CONF_THRESHOLD:
                continue
            cx, cy = int(det[0] * w), int(det[1] * h)
            bw, bh = int(det[2] * w), int(det[3] * h)
            x1     = max(0, cx - bw // 2)
            y1     = max(0, cy - bh // 2)
            if cid == PHONE_CLASS_ID:
                phone_boxes.append([x1, y1, bw, bh, conf])
            elif cid == PERSON_CLASS_ID:
                person_boxes.append([x1, y1, bw, bh, conf])

    def nms(boxes):
        if not boxes:
            return []
        rects = [[b[0], b[1], b[2], b[3]] for b in boxes]
        confs = [b[4] for b in boxes]
        idxs  = cv2.dnn.NMSBoxes(rects, confs, YOLO_CONF_THRESHOLD, YOLO_NMS_THRESHOLD)
        return idxs.flatten().tolist() if len(idxs) > 0 else []

    phone_detected = len(nms(phone_boxes)) > 0
    extra_person   = len(nms(person_boxes)) > 1

    return phone_detected, extra_person


def _detect_motion(frame: np.ndarray) -> float:
    fg = _bg_sub.apply(frame)
    fg[fg == 127] = 0
    cnts, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    return float(sum(cv2.contourArea(c) for c in cnts))
