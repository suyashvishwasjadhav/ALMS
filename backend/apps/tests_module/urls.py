from django.urls import path

from . import views

app_name = 'tests_module'

urlpatterns = [
    path('generate/', views.GenerateTestView.as_view(), name='generate'),
    path('generation-status/<str:task_id>/', views.TestGenerationStatusView.as_view(), name='generation_status'),
    path('', views.TestListView.as_view(), name='list'),
    path('<uuid:test_id>/', views.TestDetailView.as_view(), name='detail'),
    path('<uuid:test_id>/update/', views.TestUpdateView.as_view(), name='update'),
    path('<uuid:test_id>/publish/', views.PublishTestView.as_view(), name='publish'),
    path('<uuid:test_id>/allow-retake/', views.AllowStudentRetakeView.as_view(), name='allow_retake'),
    path('<uuid:test_id>/delete/', views.DeleteTestView.as_view(), name='delete'),
    path('<uuid:test_id>/start/', views.StartTestAttemptView.as_view(), name='start_attempt'),
    path('<uuid:test_id>/results/', views.GuideTestResultsView.as_view(), name='guide_results'),
    path('attempts/<uuid:attempt_id>/submit/', views.SubmitTestAttemptView.as_view(), name='submit_attempt'),
    path('attempts/<uuid:attempt_id>/result/', views.TestAttemptResultView.as_view(), name='attempt_result'),
]
