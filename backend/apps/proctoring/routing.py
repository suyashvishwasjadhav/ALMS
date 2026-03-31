from django.urls import re_path
from .consumers import ProctorConsumer

websocket_urlpatterns = [
    re_path(
        r"ws/proctor/(?P<session_id>[0-9a-f-]{36})/$",
        ProctorConsumer.as_asgi(),
    ),
]
