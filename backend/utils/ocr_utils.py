"""
OCR utility for assignment handwritten pages.

Current mode: macOS native Vision Framework via pyobjc (offline, no API cost).

Google Cloud Vision OCR paths are intentionally disabled for now.
When you later create GCP credentials, you can re-enable the previous implementation.
"""
import logging
import os
import tempfile

logger = logging.getLogger(__name__)

_mac_vision_ready = None


def _ensure_mac_vision():
    """
    Lazy-import macOS Vision bridge modules.
    Returns (Vision, Quartz, NSURL) or (None, None, None) if unavailable.
    """
    global _mac_vision_ready
    if _mac_vision_ready is not None:
        return _mac_vision_ready

    try:
        import Vision  # type: ignore
        import Quartz  # type: ignore
        from Cocoa import NSURL  # type: ignore
        _mac_vision_ready = (Vision, Quartz, NSURL)
    except Exception as exc:
        logger.warning(
            'macOS Vision OCR unavailable. Install pyobjc (pip install pyobjc). Error: %s',
            exc,
        )
        _mac_vision_ready = (None, None, None)
    return _mac_vision_ready


def _extract_text_from_ci_image(ci_image, Vision) -> dict:
    """
    Shared Vision OCR execution for a loaded CIImage.
    Returns: { 'text': str, 'confidence': float }
    """
    if ci_image is None:
        return {'text': '', 'confidence': 0.0}

    try:
        handler = Vision.VNImageRequestHandler.alloc().initWithCIImage_options_(ci_image, None)
        request = Vision.VNRecognizeTextRequest.alloc().init()

        # Better handwriting quality (slower).
        request.setRecognitionLevel_(Vision.VNRequestTextRecognitionLevelAccurate)
        request.setUsesLanguageCorrection_(True)

        ok, err = handler.performRequests_error_([request], None)
        if not ok:
            logger.error('macOS Vision request failed: %s', err)
            return {'text': '', 'confidence': 0.0}

        observations = request.results() or []
        lines = []
        confidences = []

        for obs in observations:
            candidates = obs.topCandidates_(1)
            if not candidates:
                continue

            top = candidates[0]
            text_line = str(top.string() or '').strip()
            if text_line:
                lines.append(text_line)

            try:
                conf = float(top.confidence())
                if conf > 0:
                    confidences.append(conf)
            except Exception:
                pass

        combined = '\n'.join(lines).strip()
        avg_conf = (sum(confidences) / len(confidences)) if confidences else 0.0
        return {'text': combined, 'confidence': round(avg_conf, 4)}

    except Exception as exc:
        logger.error('macOS Vision OCR processing error: %s', exc)
        return {'text': '', 'confidence': 0.0}


def extract_text_from_image_bytes(image_bytes: bytes) -> dict:
    """
    Runs macOS Vision OCR on image bytes.
    Returns: { 'text': str, 'confidence': float }
    """
    Vision, Quartz, NSURL = _ensure_mac_vision()
    if Vision is None:
        return {'text': '', 'confidence': 0.0}

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as tmp:
            tmp.write(image_bytes)
            tmp_path = tmp.name

        image_url = NSURL.fileURLWithPath_(tmp_path)
        image = Quartz.CIImage.imageWithContentsOfURL_(image_url)
        return _extract_text_from_ci_image(image, Vision)

    except Exception as exc:
        logger.error('macOS Vision OCR extraction error: %s', exc)
        return {'text': '', 'confidence': 0.0}
    finally:
        if tmp_path:
            try:
                os.remove(tmp_path)
            except Exception:
                pass


# NOTE: Google OCR is intentionally commented out per local/offline requirement.
# Keep this placeholder so re-enable is straightforward when GCP is ready.
#
# def get_google_vision_client():
#     from google.cloud import vision
#     return vision.ImageAnnotatorClient()


def extract_text_from_multiple_images(image_bytes_list: list) -> dict:
    """
    OCRs multiple pages and concatenates results.
    Returns: { 'text': combined_str, 'confidence': avg_float }
    """
    all_texts = []
    all_confidences = []

    for idx, img_bytes in enumerate(image_bytes_list):
        result = extract_text_from_image_bytes(img_bytes)
        if result['text']:
            all_texts.append(result['text'])
        if result['confidence'] > 0:
            all_confidences.append(result['confidence'])
        logger.info('OCR page %d: %d chars, conf=%.2f', idx + 1, len(result['text']), result['confidence'])

    combined_text = '\n\n'.join(all_texts)
    avg_conf = sum(all_confidences) / len(all_confidences) if all_confidences else 0.0
    return {'text': combined_text, 'confidence': round(avg_conf, 4)}
