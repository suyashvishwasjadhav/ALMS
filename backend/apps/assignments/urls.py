from django.urls import path

from . import views
from . import diagram_views

app_name = 'assignments'

urlpatterns = [
    path('diagrams/', diagram_views.DiagramEvaluationListCreateView.as_view(), name='diagram_list_create'),
    path('diagrams/<uuid:task_id>/toggle-marks/', diagram_views.ToggleDiagramMarksView.as_view(), name='diagram_toggle_marks'),
    path('diagrams/<uuid:task_id>/submissions/', diagram_views.DiagramTaskSubmissionsView.as_view(), name='diagram_task_submissions'),
    path('diagrams/<uuid:task_id>/submit/', diagram_views.DiagramSubmissionView.as_view(), name='diagram_submit'),
    path('diagrams/submissions/<uuid:submission_id>/status/', diagram_views.DiagramSubmissionStatusView.as_view(), name='diagram_submission_status'),
    path('diagrams/submissions/<uuid:submission_id>/', diagram_views.DiagramSubmissionDetailView.as_view(), name='diagram_submission_detail'),
    path('', views.AssignmentListCreateView.as_view(), name='assignment_list_create'),
    path('<uuid:assignment_id>/submit/', views.SubmissionCreateView.as_view(), name='submit'),
    path('<uuid:assignment_id>/submissions/', views.AssignmentSubmissionsView.as_view(), name='all_submissions'),
    path('<uuid:assignment_id>/toggle-marks/', views.ToggleMarksVisibilityView.as_view(), name='toggle_marks'),
    path('<uuid:assignment_id>/flagged/', views.FlaggedSubmissionsView.as_view(), name='flagged'),
    path('<uuid:assignment_id>/my-submission/', views.StudentMySubmissionsView.as_view(), name='my_submission'),
    path('submissions/<uuid:submission_id>/', views.SubmissionDetailView.as_view(), name='submission_detail'),
    path('submissions/<uuid:submission_id>/status/', views.SubmissionStatusView.as_view(), name='submission_status'),
    path('submissions/<uuid:submission_id>/override/', views.OverrideScoreView.as_view(), name='override_score'),
    path('submissions/<uuid:submission_id>/retry/', views.RetryEvaluationView.as_view(), name='retry_evaluation'),
]
