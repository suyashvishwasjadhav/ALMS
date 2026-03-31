import logging
import re
import secrets
from urllib.parse import urlencode

import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils import timezone
from django.db import transaction
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from apps.organisations.models import Organisation
from utils.email_utils import send_login_alert_email
from utils.ua_parser import parse_user_agent
from utils.response import success_response, created_response, error_response, forbidden_response, not_found_response
from utils.throttles import (
    LoginRateThrottle,
    OTPEmailThrottle,
    OTPRequestThrottle,
    OTPVerifyThrottle,
    PasswordResetThrottle,
    RegistrationThrottle,
)
from utils.permissions import IsProfileComplete
from apps.authentication.tasks import send_login_alert_task
from .models import LoginHistory
from .serializers import (
    AdminRegistrationSerializer,
    LoginSerializer,
    ProfileCompletionSerializer,
    UserSerializer,
)

User = get_user_model()
logger = logging.getLogger(__name__)

GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo'


def get_tokens_for_user(user):
    """Generate JWT access and refresh tokens for a user."""
    refresh = RefreshToken.for_user(user)
    refresh['role'] = user.role
    refresh['email'] = user.email
    refresh['full_name'] = user.full_name
    if user.organisation_id:
        refresh['organisation_id'] = str(user.organisation_id)
        refresh['organisation_name'] = user.organisation.name
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }


def record_login(user, request):
    """Record a login event in LoginHistory and send alert to admins."""
    ip = _get_client_ip(request)
    ua_string = request.META.get('HTTP_USER_AGENT', '')
    ua_data = parse_user_agent(ua_string)

    LoginHistory.objects.create(
        user=user,
        ip_address=ip,
        user_agent=ua_string,
        browser=ua_data['browser'],
        operating_system=ua_data['operating_system'],
        device_type=ua_data['device_type'],
        login_at=timezone.now(),
    )

    # Send alert emails via Celery for Admin role
    if user.is_admin:
        send_login_alert_task.delay(
            user_id=str(user.id),
            ip_address=ip,
            browser=ua_data["browser"],
            operating_system=ua_data["operating_system"],
            device_type=ua_data["device_type"],
        )

    # Enforce single active session
    new_token = secrets.token_hex(32)
    user.active_session_token = new_token
    user.last_login = timezone.now()
    user.save(update_fields=['active_session_token', 'last_login'])


def _get_client_ip(request):
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', '0.0.0.0')


class GoogleOAuthInitView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        state = secrets.token_urlsafe(32)
        flow = request.query_params.get('flow', 'signup')

        # Store state in cache for CSRF validation (5 minute TTL)
        cache.set(f'oauth_state_{state}', flow, timeout=300)

        params = {
            'client_id': settings.GOOGLE_CLIENT_ID,
            'redirect_uri': settings.GOOGLE_REDIRECT_URI,
            'response_type': 'code',
            'scope': 'openid email profile',
            'state': state,
            'access_type': 'offline',
            'prompt': 'select_account',
        }
        oauth_url = f'{GOOGLE_AUTH_URL}?{urlencode(params)}'
        return Response({'oauth_url': oauth_url, 'state': state})


class GoogleOAuthCallbackView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        code = request.query_params.get('code')
        state = request.query_params.get('state')

        if not code or not state:
            return error_response('Missing code or state parameter.')

        # Validate CSRF state
        cached_flow = cache.get(f'oauth_state_{state}')
        if not cached_flow:
            return error_response('Invalid or expired OAuth state.')
        cache.delete(f'oauth_state_{state}')

        # Exchange code for tokens
        token_response = requests.post(GOOGLE_TOKEN_URL, data={
            'code': code,
            'client_id': settings.GOOGLE_CLIENT_ID,
            'client_secret': settings.GOOGLE_CLIENT_SECRET,
            'redirect_uri': settings.GOOGLE_REDIRECT_URI,
            'grant_type': 'authorization_code',
        })

        if token_response.status_code != 200:
            return error_response('Failed to exchange code with Google.')

        google_tokens = token_response.json()
        google_access_token = google_tokens.get('access_token')

        # Fetch user profile from Google
        profile_response = requests.get(
            GOOGLE_USERINFO_URL,
            headers={'Authorization': f'Bearer {google_access_token}'},
        )

        if profile_response.status_code != 200:
            return error_response('Failed to fetch Google profile.')

        profile = profile_response.json()
        google_id = profile.get('sub')
        email = profile.get('email')
        full_name = profile.get('name', '')
        profile_photo = profile.get('picture', '')

        # ── LOGIN FLOW: find user and issue tokens immediately ────────────────
        if cached_flow == 'login':
            try:
                user = User.objects.select_related('organisation').get(email=email)
            except User.DoesNotExist:
                return success_response(data={
                    'flow': 'login',
                    'google_token': None,
                    'email': email,
                    'full_name': full_name,
                    'profile_photo_url': profile_photo,
                    'tokens': None,
                    'user': None,
                })

            if not user.is_active:
                return error_response('This account has been deactivated. Contact your administrator.', status=403)

            # Keep google_id and photo in sync on login
            updated_fields = []
            if not user.google_id and google_id:
                user.google_id = google_id
                updated_fields.append('google_id')
            if google_access_token:
                user.google_access_token = google_access_token
                updated_fields.append('google_access_token')
            if updated_fields:
                user.save(update_fields=updated_fields)

            tokens = get_tokens_for_user(user)
            record_login(user, request)

            return success_response(data={
                'flow': 'login',
                'google_token': None,
                'email': email,
                'full_name': full_name,
                'profile_photo_url': profile_photo,
                'tokens': tokens,
                'user': UserSerializer(user).data,
            })

        # ── SIGNUP FLOW: store profile in cache for Step 2 ────────────────────
        temp_token = secrets.token_urlsafe(32)
        cache.set(f'google_profile_{temp_token}', {
            'google_id': google_id,
            'email': email,
            'full_name': full_name,
            'profile_photo_url': profile_photo,
            'google_access_token': google_access_token,
            'flow': cached_flow,
        }, timeout=600)

        return success_response(data={
            'google_token': temp_token,
            'email': email,
            'full_name': full_name,
            'profile_photo_url': profile_photo,
            'flow': cached_flow,
        })


class AdminRegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [RegistrationThrottle]

    def post(self, request):
        serializer = AdminRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # Retrieve cached Google profile
        google_profile = cache.get(f'google_profile_{data["google_token"]}')
        if not google_profile:
            return error_response('Google session expired. Please restart the sign-up process.')

        email = google_profile['email']

        # Check if user already exists
        if User.objects.filter(email=email).exists():
            return error_response('An account with this Google email already exists. Please login instead.', status=409)

        with transaction.atomic():
            # Create Organisation
            organisation = Organisation.objects.create(name=data['organisation_name'])

            # Create Admin User
            user = User.objects.create_user(
                email=email,
                full_name=google_profile['full_name'],
                role=User.Role.ADMIN,
                password=data['password'],
                profile_photo_url=google_profile.get('profile_photo_url'),
                google_id=google_profile.get('google_id'),
                google_access_token=google_profile.get('google_access_token'),
                organisation=organisation,
                is_profile_complete=True,
            )

            # Link admin to org
            organisation.admin = user
            organisation.save(update_fields=['admin'])

        # Clean up cache
        cache.delete(f'google_profile_{data["google_token"]}')

        # Issue JWT tokens
        tokens = get_tokens_for_user(user)
        record_login(user, request)

        return created_response(
            data={
                'tokens': tokens,
                'user': UserSerializer(user).data,
            },
            message=f'Organisation "{organisation.name}" created successfully.'
        )


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data['email']
        password = serializer.validated_data['password']

        try:
            user = User.objects.select_related('organisation').get(email=email)
        except User.DoesNotExist:
            return error_response('No account found with this email address.', status=401)

        if not user.check_password(password):
            return error_response('Incorrect password. Please try again.', status=401)

        if not user.is_active:
            return forbidden_response('This account has been deactivated. Contact your administrator.')

        if not user.is_profile_complete:
            return forbidden_response('Please complete your profile setup via the invitation link sent to your email.')

        tokens = get_tokens_for_user(user)
        record_login(user, request)

        return success_response(data={
            'tokens': tokens,
            'user': UserSerializer(user).data,
        })


class ProfileCompletionView(APIView):
    """
    GET /api/v1/auth/complete-profile/?token=...
    POST /api/v1/auth/complete-profile/
    Used by Guide and Student after clicking the email invite link.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        token = request.query_params.get('token')
        if not token:
            return error_response('Missing invite token.')
        
        user_id = cache.get(f'invite_token_{token}')
        if not user_id:
            return error_response('This invitation link has expired or is invalid.')
        
        try:
            user = User.objects.get(id=user_id)
            return success_response(data={'full_name': user.full_name})
        except User.DoesNotExist:
            return not_found_response('User')

    def post(self, request):
        serializer = ProfileCompletionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # Look up invite token
        user_id = cache.get(f'invite_token_{data["invite_token"]}')
        if not user_id:
            return error_response('This invitation link has expired or is invalid. Please request a new one from your administrator.')

        try:
            user = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return not_found_response('User')

        if user.is_profile_complete:
            return error_response('Your profile is already complete. Please log in.')

        user.set_password(data['password'])
        user.is_profile_complete = True
        user.save(update_fields=['password', 'is_profile_complete'])

        cache.delete(f'invite_token_{data["invite_token"]}')

        tokens = get_tokens_for_user(user)
        record_login(user, request)

        return success_response(
            data={
                'tokens': tokens,
                'user': UserSerializer(user).data,
            },
            message='Profile completed successfully. Welcome to ALMS!'
        )


class MeView(APIView):
    permission_classes = [IsAuthenticated, IsProfileComplete]

    def get(self, request):
        user = User.objects.select_related('organisation').get(id=request.user.id)
        return success_response(data={'user': UserSerializer(user).data})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        request.user.active_session_token = None
        request.user.save(update_fields=['active_session_token'])
        return success_response(message='Logged out successfully.')


class ForgotPasswordRequestView(APIView):
    """POST /api/v1/auth/forgot-password/request/"""

    permission_classes = [AllowAny]
    throttle_classes = [OTPRequestThrottle, OTPEmailThrottle]

    def post(self, request):
        email = request.data.get('email', '').strip().lower()
        if not email:
            return error_response('Email is required.')

        otp = str(secrets.randbelow(900000) + 100000)
        otp_key = f'password_reset_otp_{email}'
        attempt_key = f'password_reset_attempts_{email}'

        cache.set(attempt_key, 0, timeout=600)
        cache.set(otp_key, otp, timeout=600)

        user_exists = User.objects.filter(email=email, is_active=True).exists()
        if user_exists:
            from apps.authentication.tasks import send_otp_email_task
            send_otp_email_task.delay(email, otp)

        return success_response(
            message='If this email is registered, you will receive a password reset OTP within 1 minute.',
        )


class ForgotPasswordVerifyOTPView(APIView):
    """POST /api/v1/auth/forgot-password/verify/"""

    permission_classes = [AllowAny]
    throttle_classes = [OTPVerifyThrottle]

    def post(self, request):
        email = request.data.get('email', '').strip().lower()
        otp_input = request.data.get('otp', '').strip()

        if not email or not otp_input:
            return error_response('Email and OTP are required.')

        otp_key = f'password_reset_otp_{email}'
        attempt_key = f'password_reset_attempts_{email}'

        attempts = cache.get(attempt_key, 0)
        if attempts >= 3:
            cache.delete(otp_key)
            return error_response(
                'Too many incorrect attempts. Please request a new OTP.',
                status=429,
            )

        stored_otp = cache.get(otp_key)
        if not stored_otp:
            return error_response('OTP has expired. Please request a new one.')

        if stored_otp != otp_input:
            cache.set(attempt_key, attempts + 1, timeout=600)
            remaining = 3 - (attempts + 1)
            return error_response(f'Incorrect OTP. {remaining} attempt(s) remaining.')

        reset_token = secrets.token_urlsafe(48)
        cache.set(f'password_reset_token_{reset_token}', email, timeout=300)
        cache.delete(otp_key)
        cache.delete(attempt_key)

        return success_response(data={'reset_token': reset_token})


class ForgotPasswordResetView(APIView):
    """POST /api/v1/auth/forgot-password/reset/"""

    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        reset_token = request.data.get('reset_token', '')
        new_password = request.data.get('new_password', '')
        confirm_password = request.data.get('confirm_password', '')

        if not reset_token or not new_password:
            return error_response('reset_token and new_password are required.')

        if new_password != confirm_password:
            return error_response('Passwords do not match.')

        if len(new_password) < 8:
            return error_response('Password must be at least 8 characters.')
        if not re.search(r'[A-Z]', new_password):
            return error_response('Password must contain at least one uppercase letter.')
        if not re.search(r'[a-z]', new_password):
            return error_response('Password must contain at least one lowercase letter.')
        if not re.search(r'[0-9]', new_password):
            return error_response('Password must contain at least one number.')
        if not re.search(r'[!@#$%^&*(),.?":{}|<>]', new_password):
            return error_response('Password must contain at least one special character.')

        token_key = f'password_reset_token_{reset_token}'
        email = cache.get(token_key)
        if not email:
            return error_response(
                'Reset token has expired or is invalid. Please restart the process.',
            )

        try:
            user = User.objects.get(email=email, is_active=True)
        except User.DoesNotExist:
            return error_response('User not found.', status=404)

        user.set_password(new_password)
        user.active_session_token = None
        user.save(update_fields=['password', 'active_session_token'])
        cache.delete(token_key)

        return success_response(
            message='Password reset successfully. Please log in with your new password.',
        )


class LoginHistoryView(APIView):
    """GET /api/v1/auth/login-history/?limit=10"""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        limit = min(int(request.query_params.get('limit', 10)), 50)
        history = LoginHistory.objects.filter(user=request.user).order_by('-login_at')[:limit]

        return success_response(
            data={
                'history': [
                    {
                        'id': str(h.id),
                        'ip_address': h.ip_address,
                        'browser': h.browser,
                        'operating_system': h.operating_system,
                        'device_type': h.device_type,
                        'login_at': h.login_at.isoformat(),
                        'was_suspicious': h.was_suspicious,
                    }
                    for h in history
                ],
            },
        )


class UpdateProfileView(APIView):
    """
    PATCH /api/v1/auth/profile/update/
    All roles: update profile photo (upload or URL).
    Admin: also update organisation name.
    """
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        from utils.throttles import FileUploadThrottle
        user = request.user
        updated_fields = []

        photo_file = request.FILES.get('profile_photo')
        if photo_file:
            if photo_file.size > 5 * 1024 * 1024:
                return error_response('Profile photo must be under 5 MB.')
            if not photo_file.content_type.startswith('image/'):
                return error_response('Only image files are allowed.')
            try:
                import uuid as _uuid
                from utils.storage_utils import upload_file_to_gcs, generate_signed_url
                gcs_path = f'profile_photos/{user.id}/{_uuid.uuid4().hex}.jpg'
                photo_file.seek(0)
                upload_file_to_gcs(photo_file, gcs_path, photo_file.content_type)
                user.profile_photo_url = generate_signed_url(gcs_path, expiration_seconds=31536000)
                updated_fields.append('profile_photo_url')
            except Exception as exc:
                logger.error('Profile photo upload failed: %s', exc)
                return error_response('Photo upload failed. Please try again.')

        elif request.data.get('profile_photo_url'):
            user.profile_photo_url = request.data['profile_photo_url']
            updated_fields.append('profile_photo_url')

        if updated_fields:
            user.save(update_fields=updated_fields)

        if user.is_admin:
            new_org_name = str(request.data.get('organisation_name', '')).strip()
            if new_org_name and user.organisation:
                user.organisation.name = new_org_name
                user.organisation.save(update_fields=['name'])

        return success_response(
            data={'user': UserSerializer(user).data},
            message='Profile updated successfully.',
        )


class NotificationsView(APIView):
    """
    GET /api/v1/auth/notifications/
    Returns unread message count + recent threads + proctor alerts (guide only).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        # Messaging
        try:
            from apps.messaging.models import MessageThread
            threads_qs = (
                MessageThread.objects.filter(participant_a=user) |
                MessageThread.objects.filter(participant_b=user)
            )
            threads = threads_qs.order_by('-last_message_at').select_related(
                'participant_a', 'participant_b'
            )[:5]

            total_unread = 0
            thread_items = []
            for t in threads:
                other = t.get_other_participant(user)
                unread = t.messages.filter(is_read=False).exclude(sender=user).count()
                total_unread += unread
                if unread > 0:
                    thread_items.append({
                        'thread_id': str(t.id),
                        'other_name': other.full_name if other else '',
                        'other_role': other.role if other else '',
                        'other_photo': other.profile_photo_url if other else None,
                        'preview': (t.last_message_preview or '')[:60],
                        'last_message_at': t.last_message_at.isoformat() if t.last_message_at else None,
                        'unread_count': unread,
                    })
        except Exception as exc:
            logger.warning('Notifications: messaging query failed: %s', exc)
            total_unread = 0
            thread_items = []

        # Proctor alerts (guides only)
        proctor_alerts = []
        if getattr(user, 'is_guide', False):
            try:
                from apps.proctoring.models import ProctorSession, ViolationEvent
                from django.utils import timezone as tz
                from datetime import timedelta

                active_sessions = ProctorSession.objects.filter(
                    status='active',
                    test_attempt__test__course__course_guides__guide=user,
                    started_at__gte=tz.now() - timedelta(hours=4),
                ).select_related('student', 'test_attempt__test')

                for session in active_sessions:
                    recent_critical = ViolationEvent.objects.filter(
                        session=session,
                        severity='critical',
                        occurred_at__gte=tz.now() - timedelta(minutes=5),
                    ).count()
                    if recent_critical > 0:
                        proctor_alerts.append({
                            'session_id': str(session.id),
                            'student_name': session.student.full_name,
                            'test_title': session.test_attempt.test.title,
                            'critical_violations': recent_critical,
                            'total_violations': session.total_violations,
                        })
            except Exception as exc:
                logger.warning('Notifications: proctor alerts query failed: %s', exc)

        return success_response(data={
            'total_unread_messages': total_unread,
            'message_threads': thread_items,
            'proctor_alerts': proctor_alerts,
            'total_alerts': len(proctor_alerts),
        })
