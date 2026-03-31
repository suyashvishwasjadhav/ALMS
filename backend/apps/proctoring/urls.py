from django.urls import path
from . import views

app_name = "proctoring"

urlpatterns = [
    path(
        "start-session/",
        views.StartProctorSessionView.as_view(),
        name="start_session",
    ),
    path(
        "sessions/<uuid:session_id>/status/",
        views.ProctorSessionStatusView.as_view(),
        name="session_status",
    ),
    path(
        "sessions/<uuid:session_id>/analytics/",
        views.ProctorAnalyticsView.as_view(),
        name="analytics",
    ),
    path(
        "sessions/<uuid:session_id>/terminate/",
        views.ForceTerminateSessionView.as_view(),
        name="force_terminate",
    ),
    path(
        "tests/<uuid:test_id>/sessions/",
        views.TestProctorSessionsView.as_view(),
        name="test_sessions",
    ),
]
