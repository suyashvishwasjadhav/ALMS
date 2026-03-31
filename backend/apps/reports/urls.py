from django.urls import path

from . import views

app_name = 'reports'

urlpatterns = [
    path('performance/', views.StudentPerformanceDashboardView.as_view(), name='performance'),
    path('performance/<uuid:student_id>/summary/', views.StudentAISummaryView.as_view(), name='ai_summary'),
    path('override/', views.OverrideMarkView.as_view(), name='override'),
    path('export/student/', views.ExportStudentReportView.as_view(), name='export_student'),
    path('export/course/', views.ExportCourseGradeSheetView.as_view(), name='export_course'),
    path('export/test/', views.ExportTestResultsView.as_view(), name='export_test'),
    path('export/job/<str:job_id>/', views.ExportJobStatusView.as_view(), name='export_job_status'),
]
