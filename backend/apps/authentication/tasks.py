# backend/apps/authentication/tasks.py
from celery import shared_task
from utils.email_utils import send_login_alert_email, send_invitation_email
import logging

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=10, queue='emails')
def send_otp_email_task(self, recipient_email: str, otp: str):
    """Sends password-reset OTP email asynchronously (Phase 13)."""
    try:
        from utils.email_utils import send_otp_email
        send_otp_email(recipient_email, otp)
    except Exception as exc:
        logger.error('OTP email failed for %s: %s', recipient_email, exc)
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_login_alert_task(self, user_id: str, ip_address: str,
                          browser: str, operating_system: str, device_type: str):
    """Sends login alert email asynchronously."""
    try:
        from django.contrib.auth import get_user_model
        User = get_user_model()
        user = User.objects.get(id=user_id)
        send_login_alert_email(
            user=user,
            ip_address=ip_address,
            browser=browser,
            operating_system=operating_system,
            device_type=device_type,
        )
    except Exception as exc:
        logger.error(f"Login alert email failed for user {user_id}: {exc}")
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_invitation_email_task(self, recipient_email: str, full_name: str,
                                role: str, organisation_name: str, invite_link: str):
    """Sends invitation email to a new guide or student asynchronously."""
    try:
        send_invitation_email(
            recipient_email=recipient_email,
            full_name=full_name,
            role=role,
            organisation_name=organisation_name,
            invite_link=invite_link,
        )
    except Exception as exc:
        logger.error(f"Invitation email failed for {recipient_email}: {exc}")
        raise self.retry(exc=exc)
