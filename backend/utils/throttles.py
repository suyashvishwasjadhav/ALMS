"""DRF throttle classes for sensitive endpoints (Phase 13)."""
import hashlib

from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


class OTPRequestThrottle(AnonRateThrottle):
    scope = 'otp_request'


class OTPVerifyThrottle(AnonRateThrottle):
    scope = 'otp_verify'


class OTPEmailThrottle(AnonRateThrottle):
    """Limits OTP requests per email address (not only per IP)."""

    scope = 'otp_email'

    def get_cache_key(self, request, view):
        email = (request.data.get('email') or '').strip().lower()
        if not email:
            return None
        hashed = hashlib.sha256(email.encode()).hexdigest()[:16]
        return self.cache_format % {'scope': self.scope, 'ident': hashed}


class RegistrationThrottle(AnonRateThrottle):
    scope = 'registration'


class FileUploadThrottle(UserRateThrottle):
    scope = 'file_upload'


class AIQueryThrottle(UserRateThrottle):
    scope = 'ai_query'


class PasswordResetThrottle(AnonRateThrottle):
    scope = 'password_reset'
