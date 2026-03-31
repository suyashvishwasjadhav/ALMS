import os
from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator
from apps.messaging.middleware import JWTAuthMiddleware

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')

django_asgi_app = get_asgi_application()

def get_websocket_urlpatterns():
    from apps.messaging.routing import websocket_urlpatterns as messaging_ws

    all_patterns = list(messaging_ws)
    try:
        from apps.proctoring.routing import websocket_urlpatterns as proctor_ws
        all_patterns += list(proctor_ws)
    except ImportError:
        pass
    return all_patterns

application = ProtocolTypeRouter({
    'http': django_asgi_app,
    'websocket': AllowedHostsOriginValidator(
        JWTAuthMiddleware(
            URLRouter(get_websocket_urlpatterns())
        )
    ),
})
