import io
import logging
import uuid as _uuid
from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=10, queue="default")
def upload_evidence_screenshot_task(
    self,
    session_id: str,
    violation_event_id: str,
    image_b64: str,
    violation_type: str,
):
    """
    Uploads a violation evidence screenshot to GCS/MinIO and saves the path
    on the ViolationEvent record.
    Runs asynchronously so the WebSocket consumer is not blocked.
    """
    try:
        import base64
        from django.apps import apps
        from utils.storage_utils import upload_file_to_gcs

        ViolationEvent = apps.get_model("proctoring", "ViolationEvent")

        img_bytes = base64.b64decode(image_b64)
        gcs_path  = (
            f"proctor_evidence/{session_id}/"
            f"{violation_type}_{_uuid.uuid4().hex[:8]}.jpg"
        )
        upload_file_to_gcs(io.BytesIO(img_bytes), gcs_path, "image/jpeg")

        ViolationEvent.objects.filter(id=violation_event_id).update(
            screenshot_gcs_path=gcs_path
        )
        logger.info(f"Evidence screenshot saved: {gcs_path}")

    except Exception as exc:
        logger.error(f"Screenshot upload failed for event {violation_event_id}: {exc}")
        raise self.retry(exc=exc)


@shared_task(bind=True, queue="default")
def compute_session_integrity_task(self, session_id: str):
    """
    Recomputes and saves the integrity score for a session after it ends.
    Counts violations by severity from ViolationEvent records (source of truth).
    """
    try:
        from django.apps import apps
        ProctorSession = apps.get_model("proctoring", "ProctorSession")
        ViolationEvent = apps.get_model("proctoring", "ViolationEvent")

        session  = ProctorSession.objects.get(id=session_id)
        events   = ViolationEvent.objects.filter(session=session)

        critical = events.filter(severity="critical").count()
        high     = events.filter(severity="high").count()
        medium   = events.filter(severity="medium").count()
        low      = events.filter(severity="low").count()

        session.critical_violations = critical
        session.high_violations     = high
        session.medium_violations   = medium
        session.low_violations      = low
        session.total_violations    = critical + high + medium + low
        session.integrity_score     = session.compute_integrity_score()
        session.save(update_fields=[
            "critical_violations", "high_violations", "medium_violations",
            "low_violations", "total_violations", "integrity_score",
        ])
        logger.info(f"Session {session_id} integrity score: {session.integrity_score}")

    except Exception as exc:
        logger.error(f"Integrity compute failed for {session_id}: {exc}")
        raise
