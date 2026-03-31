from django.urls import path
from . import views

app_name = 'courses'

urlpatterns = [
    path('', views.CourseListCreateView.as_view(), name='course_list_create'),
    path('my-courses/', views.GuideCourseListView.as_view(), name='my_courses'),
    path('available-members/', views.OrgMembersForCourseView.as_view(), name='available_members'),
    path('<uuid:course_id>/', views.CourseDetailView.as_view(), name='course_detail'),
]
