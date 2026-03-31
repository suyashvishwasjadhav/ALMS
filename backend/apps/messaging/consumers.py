import json
import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.utils import timezone

logger = logging.getLogger(__name__)


class MessagingConsumer(AsyncWebsocketConsumer):
    """WebSocket consumer for real-time messaging."""

    async def connect(self):
        user = self.scope.get('user')
        if user is None or not getattr(user, 'is_authenticated', False):
            await self.close(code=4001)
            return

        self.user = user
        self.room_group_name = f'user_{str(user.id)}'
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()
        logger.info('WebSocket connected: %s', user.email)

    async def disconnect(self, close_code):
        if hasattr(self, 'room_group_name'):
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        logger.info('WebSocket disconnected: %s', getattr(self, 'user', 'unknown'))

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
            msg_type = data.get('type')

            if msg_type == 'send_message':
                await self._handle_send_message(data)
            elif msg_type == 'mark_read':
                await self._handle_mark_read(data)
            elif msg_type == 'typing':
                await self._handle_typing(data)
        except Exception as exc:
            logger.error('WebSocket receive error: %s', exc)
            await self.send(json.dumps({'type': 'error', 'message': str(exc)}))

    async def _handle_send_message(self, data):
        content = data.get('content', '').strip()
        if not content:
            await self.send(json.dumps({'type': 'error', 'message': 'Message content cannot be empty.'}))
            return
        if len(content) > 5000:
            await self.send(json.dumps({'type': 'error', 'message': 'Message too long. Maximum 5000 characters.'}))
            return

        recipient_id = data.get('recipient_id')
        if not recipient_id:
            await self.send(json.dumps({'type': 'error', 'message': 'recipient_id is required.'}))
            return

        message_data = await self._save_message(recipient_id, content)
        if not message_data:
            await self.send(json.dumps({'type': 'error', 'message': 'Recipient not found in your organisation.'}))
            return

        await self.send(json.dumps({'type': 'message_sent', 'message': message_data}))

        recipient_room = f'user_{recipient_id}'
        await self.channel_layer.group_send(
            recipient_room,
            {'type': 'push_message', 'message': message_data},
        )

    async def _handle_mark_read(self, data):
        thread_id = data.get('thread_id')
        if thread_id:
            count = await self._mark_thread_read(thread_id)
            await self.send(json.dumps({'type': 'marked_read', 'thread_id': thread_id, 'count': count}))

    async def _handle_typing(self, data):
        recipient_id = data.get('recipient_id')
        if recipient_id:
            await self.channel_layer.group_send(
                f'user_{recipient_id}',
                {
                    'type': 'typing_indicator',
                    'sender_id': str(self.user.id),
                    'sender_name': self.user.full_name,
                },
            )

    async def push_message(self, event):
        await self.send(json.dumps({'type': 'new_message', 'message': event['message']}))

    async def typing_indicator(self, event):
        await self.send(json.dumps({
            'type': 'typing',
            'sender_id': event['sender_id'],
            'sender_name': event['sender_name'],
        }))

    @database_sync_to_async
    def _save_message(self, recipient_id, content):
        from django.contrib.auth import get_user_model

        from .models import Message, MessageThread

        User = get_user_model()

        try:
            recipient = User.objects.get(
                id=recipient_id,
                organisation=self.user.organisation,
                is_active=True,
            )
        except User.DoesNotExist:
            return None

        if recipient.id == self.user.id:
            return None

        thread, _ = MessageThread.get_or_create_thread(self.user, recipient)
        message = Message.objects.create(
            thread=thread,
            sender=self.user,
            content=content,
            sent_at=timezone.now(),
        )

        thread.last_message_at = message.sent_at
        thread.last_message_preview = content[:200]
        thread.save(update_fields=['last_message_at', 'last_message_preview'])

        return {
            'id': str(message.id),
            'thread_id': str(thread.id),
            'sender_id': str(self.user.id),
            'sender_name': self.user.full_name,
            'sender_role': self.user.role,
            'sender_photo': self.user.profile_photo_url,
            'recipient_id': str(recipient.id),
            'content': content,
            'sent_at': message.sent_at.isoformat(),
            'is_read': False,
        }

    @database_sync_to_async
    def _mark_thread_read(self, thread_id):
        from .models import Message, MessageThread

        try:
            thread = MessageThread.objects.get(id=thread_id)
            if self.user.id not in {thread.participant_a_id, thread.participant_b_id}:
                return 0
            updated = Message.objects.filter(
                thread=thread,
                is_read=False,
            ).exclude(sender=self.user).update(
                is_read=True,
                read_at=timezone.now(),
            )
            return updated
        except MessageThread.DoesNotExist:
            return 0
