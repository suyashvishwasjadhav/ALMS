import logging
import time

logger = logging.getLogger(__name__)


class RequestLoggingMiddleware:
    """Logs incoming requests with method, path, response time, and client IP."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        start_time = time.time()
        response = self.get_response(request)
        duration = time.time() - start_time
        logger.info(
            f'{request.method} {request.path} → {response.status_code} '
            f'[{duration:.3f}s] IP={self._get_client_ip(request)}'
        )
        return response

    def _get_client_ip(self, request):
        xff = request.META.get('HTTP_X_FORWARDED_FOR')
        if xff:
            return xff.split(',')[0].strip()
        return request.META.get('REMOTE_ADDR', 'unknown')


class InputSanitisationMiddleware:
    """
    Placeholder for request-body sanitisation. DRF parses bodies later;
    heavy stripping is risky for JSON APIs — extend selectively if needed.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)


class SecurityHeadersMiddleware:
    """Security headers + CSP (WebSocket, Gemini, Groq, proctoring media)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response['X-Content-Type-Options'] = 'nosniff'
        response['X-Frame-Options'] = 'DENY'
        response['X-XSS-Protection'] = '1; mode=block'
        response['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        # Allow getUserMedia for proctored exams (self = same origin)
        response['Permissions-Policy'] = (
            'camera=(self), microphone=(self), geolocation=()'
        )
        response['Content-Security-Policy'] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data: blob: https:; "
            "media-src 'self' blob:; "
            "connect-src 'self' ws: wss: http://localhost:8000 http://127.0.0.1:8000 "
            "https://generativelanguage.googleapis.com https://api.groq.com https://api.deepseek.com; "
            "worker-src 'self' blob:; "
            "frame-src 'none'; "
            "object-src 'none';"
        )
        return response


class SingleSessionEnforcementMiddleware:
    """
    Stub for single active session checks. JWT users are authenticated in DRF,
    not here — blacklist + active_session_token rotation on login do the real work.
    """

    SKIP_PATHS = (
        '/api/v1/auth/',
        '/admin/',
        '/health/',
        '/ws/',
        '/static/',
    )

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        skip = any(request.path.startswith(p) for p in self.SKIP_PATHS)
        if (
            not skip
            and hasattr(request, 'user')
            and request.user.is_authenticated
        ):
            type(request.user).objects.filter(id=request.user.id).values_list(
                'active_session_token', flat=True
            ).first()
        return self.get_response(request)
