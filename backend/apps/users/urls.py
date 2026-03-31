from django.urls import path
from . import views

app_name = 'users'

urlpatterns = [
    # Guides
    path('guides/', views.GuideListCreateView.as_view(), name='guide_list_create'),
    path('guides/bulk-upload/', views.GuideBulkUploadView.as_view(), name='guide_bulk_upload'),
    path('guides/<uuid:user_id>/', views.GuideDetailView.as_view(), name='guide_detail'),
    path(
        'guides/<uuid:user_id>/resend-invite/',
        views.ResendInviteView.as_view(),
        {'role': 'guide'},
        name='guide_resend_invite',
    ),

    # Students
    path('students/', views.StudentListCreateView.as_view(), name='student_list_create'),
    path('students/bulk-upload/', views.StudentBulkUploadView.as_view(), name='student_bulk_upload'),
    path('students/<uuid:user_id>/', views.StudentDetailView.as_view(), name='student_detail'),
    path(
        'students/<uuid:user_id>/resend-invite/',
        views.ResendInviteView.as_view(),
        {'role': 'student'},
        name='student_resend_invite',
    ),

    # Custom Columns
    path('custom-columns/', views.CustomColumnListCreateView.as_view(), name='custom_column_list_create'),
    path('custom-columns/<uuid:col_id>/', views.CustomColumnDetailView.as_view(), name='custom_column_detail'),
]
