from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from utils.response import created_response, error_response, forbidden_response, not_found_response, success_response

from .models import Message, MessageThread

User = get_user_model()


class InboxView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        threads = (
            MessageThread.objects.filter(Q(participant_a=user) | Q(participant_b=user))
            .select_related('participant_a', 'participant_b')
            .annotate(
                unread_count=Count(
                    'messages',
                    filter=Q(messages__is_read=False) & ~Q(messages__sender=user),
                )
            )
            .order_by('-last_message_at')[:50]
        )

        result = []
        for thread in threads:
            other = thread.get_other_participant(user)
            result.append({
                'thread_id': str(thread.id),
                'other_user': {
                    'id': str(other.id),
                    'full_name': other.full_name,
                    'email': other.email,
                    'role': other.role,
                    'profile_photo_url': other.profile_photo_url,
                },
                'last_message_preview': thread.last_message_preview,
                'last_message_at': thread.last_message_at.isoformat(),
                'unread_count': thread.unread_count,
            })

        return success_response(data={'threads': result, 'total_unread': sum(t['unread_count'] for t in result)})


class ThreadMessagesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, thread_id):
        user = request.user
        try:
            thread = MessageThread.objects.select_related('participant_a', 'participant_b').get(id=thread_id)
        except MessageThread.DoesNotExist:
            return not_found_response('Thread')

        if user.id not in {thread.participant_a_id, thread.participant_b_id}:
            return forbidden_response()

        Message.objects.filter(thread=thread, is_read=False).exclude(sender=user).update(
            is_read=True,
            read_at=timezone.now(),
        )

        messages = Message.objects.filter(thread=thread).select_related('sender').order_by('sent_at')[:100]
        result = [
            {
                'id': str(m.id),
                'sender_id': str(m.sender.id),
                'sender_name': m.sender.full_name,
                'sender_role': m.sender.role,
                'sender_photo': m.sender.profile_photo_url,
                'content': m.content,
                'sent_at': m.sent_at.isoformat(),
                'is_read': m.is_read,
                'is_mine': m.sender_id == user.id,
            }
            for m in messages
        ]

        other = thread.get_other_participant(user)
        return success_response(data={
            'thread_id': str(thread.id),
            'other_user': {
                'id': str(other.id),
                'full_name': other.full_name,
                'email': other.email,
                'role': other.role,
                'profile_photo_url': other.profile_photo_url,
            },
            'messages': result,
        })


class StartConversationView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        recipient_id = request.data.get('recipient_id')
        content = str(request.data.get('message', '')).strip()

        if not recipient_id or not content:
            return error_response('recipient_id and message are required.')
        if len(content) > 5000:
            return error_response('Message too long. Maximum 5000 characters.')

        try:
            recipient = User.objects.get(
                id=recipient_id,
                organisation=request.user.organisation,
                is_active=True,
            )
        except User.DoesNotExist:
            return error_response('Recipient not found in your organisation.', status=404)

        if recipient.id == request.user.id:
            return error_response('Cannot message yourself.')

        thread, _ = MessageThread.get_or_create_thread(request.user, recipient)
        message = Message.objects.create(
            thread=thread,
            sender=request.user,
            content=content,
            sent_at=timezone.now(),
        )
        thread.last_message_at = message.sent_at
        thread.last_message_preview = content[:200]
        thread.save(update_fields=['last_message_at', 'last_message_preview'])

        return created_response(data={'thread_id': str(thread.id), 'message_id': str(message.id)})


class OrgMembersForMessagingView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        org = user.organisation
        if not org:
            return success_response(data={'contacts': []})

        members = User.objects.filter(organisation=org, is_active=True).exclude(id=user.id)
        return success_response(data={
            'contacts': [
                {
                    'id': str(m.id),
                    'full_name': m.full_name,
                    'email': m.email,
                    'role': m.role,
                    'profile_photo_url': m.profile_photo_url,
                    'is_profile_complete': m.is_profile_complete,
                }
                for m in members
            ]
        })
