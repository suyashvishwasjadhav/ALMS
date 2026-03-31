import logging

from django.core.mail import send_mail
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)


def send_login_alert_email(user, ip_address: str, browser: str, operating_system: str,
                             device_type: str, login_at=None):
    """Sends a security alert email to admin users on every login."""
    if login_at is None:
        login_at = timezone.now()

    subject = '🔐 Security Alert: New Login'
    
    html_content = f"""
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 16px;">
        <h2 style="color: #0f172a; margin-bottom: 24px;">Security Alert</h2>
        <p style="color: #475569; line-height: 1.6;">Hello {user.full_name}, a new login was detected on your ALMS Admin account.</p>
        
        <div style="background: #f8fafc; padding: 20px; border-radius: 12px; margin: 24px 0;">
            <p style="margin: 0; font-size: 14px; color: #64748b;"><b>Time:</b> {login_at.strftime('%d %b %Y, %H:%M:%S UTC')}</p>
            <p style="margin: 8px 0; font-size: 14px; color: #64748b;"><b>Browser:</b> {browser}</p>
            <p style="margin: 0; font-size: 14px; color: #64748b;"><b>IP:</b> {ip_address}</p>
        </div>
        
        <p style="color: #64748b; font-size: 13px;">If this wasn't you, please change your password immediately.</p>
    </div>
    """
    
    send_mail(
        subject=subject,
        message="", # Plain text fallback
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        html_message=html_content,
        fail_silently=True,
    )


def send_invitation_email(recipient_email: str, full_name: str, role: str,
                           organisation_name: str, invite_link: str):
    """Sends a branded invitation email with a professional call-to-action button."""
    role_label = 'Instructor' if role == 'guide' else 'Student'
    subject = f'🎓 Join {organisation_name} on ALMS'

    html_content = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; color: #1e293b; background-color: #ffffff; border: 1px solid #f1f5f9; border-radius: 24px;">
        <div style="text-align: center; margin-bottom: 32px;">
            <div style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px; border-radius: 16px; font-weight: 900; font-size: 24px;">ALMS</div>
        </div>
        
        <h1 style="font-size: 24px; font-weight: 800; color: #0f172a; margin-bottom: 16px; text-align: center;">Welcome to the Team!</h1>
        <p style="font-size: 16px; line-height: 24px; color: #475569; margin-bottom: 32px; text-align: center;">
            Hello <strong>{full_name}</strong>, you've been invited to join <strong>{organisation_name}</strong> as a <strong>{role_label}</strong>.
        </p>

        <div style="text-align: center; margin: 40px 0;">
            <a href="{invite_link}" style="background-color: #2563eb; color: #ffffff; padding: 18px 36px; border-radius: 14px; text-decoration: none; font-weight: 800; font-size: 16px; display: inline-block; box-shadow: 0 10px 15px -3px rgba(37, 99, 235, 0.4);">
                Activate Your Account
            </a>
        </div>

        <p style="font-size: 14px; color: #94a3b8; text-align: center; margin-top: 40px; border-top: 1px solid #f1f5f9; pt: 24px;">
            This link expires in 72 hours. <br>
            If the button doesn't work, copy this link: <br>
            <span style="color: #2563eb; font-size: 12px;">{invite_link}</span>
        </p>
    </div>
    """

    send_mail(
        subject=subject,
        message=f"Welcome! Activate your account here: {invite_link}",
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[recipient_email],
        html_message=html_content,
        fail_silently=False,
    )
    logger.info('Professional invitation email dispatched to %s', recipient_email)


def send_otp_email(recipient_email: str, otp: str):
    """Sends a 6-digit OTP for password reset (Phase 13)."""
    subject = '🔑 ALMS Password Reset OTP'
    message = f"""
Hello,

You requested to reset your ALMS account password.

Your One-Time Password (OTP) is:

    {otp}

This OTP is valid for 10 minutes only and can be used once.
You have 3 attempts before the OTP is invalidated.

If you did not request this, please ignore this email. Your password will not be changed.

— The ALMS Security Team
"""
    send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[recipient_email],
        fail_silently=False,
    )
