from django.urls import path
from . import views

app_name = 'organisations'

urlpatterns = [
    path('dashboard-stats/', views.OrganisationDashboardStatsView.as_view(), name='dashboard_stats'),
    path('chatbot/', views.AdminChatbotView.as_view(), name='chatbot'),
    path('guide-chatbot/', views.GuideChatbotView.as_view(), name='guide_chatbot'),
    path('student-chatbot/', views.StudentChatbotView.as_view(), name='student_chatbot'),
]
