from django.urls import path

from . import views

app_name = 'messaging'

urlpatterns = [
    path('inbox/', views.InboxView.as_view(), name='inbox'),
    path('contacts/', views.OrgMembersForMessagingView.as_view(), name='contacts'),
    path('start/', views.StartConversationView.as_view(), name='start_conversation'),
    path('threads/<uuid:thread_id>/messages/', views.ThreadMessagesView.as_view(), name='thread_messages'),
]
