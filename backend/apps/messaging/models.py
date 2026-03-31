from django.db import models
from django.utils import timezone

from utils.base_models import UUIDModel


class MessageThread(UUIDModel):
    """Persistent conversation thread between exactly two users."""

    participant_a = models.ForeignKey(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='threads_as_a',
    )
    participant_b = models.ForeignKey(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='threads_as_b',
    )
    created_at = models.DateTimeField(default=timezone.now)
    last_message_at = models.DateTimeField(default=timezone.now)
    last_message_preview = models.CharField(max_length=200, blank=True)

    class Meta:
        db_table = 'alms_message_threads'
        unique_together = ['participant_a', 'participant_b']
        ordering = ['-last_message_at']
        indexes = [
            models.Index(fields=['participant_a', '-last_message_at']),
            models.Index(fields=['participant_b', '-last_message_at']),
        ]

    def __str__(self):
        return f'Thread: {self.participant_a.email} ↔ {self.participant_b.email}'

    @classmethod
    def get_or_create_thread(cls, user_a, user_b):
        """Return a thread between two users, creating one if missing."""
        if str(user_a.id) < str(user_b.id):
            a, b = user_a, user_b
        else:
            a, b = user_b, user_a
        thread, created = cls.objects.get_or_create(participant_a=a, participant_b=b)
        return thread, created

    def get_other_participant(self, current_user):
        if self.participant_a_id == current_user.id:
            return self.participant_b
        return self.participant_a


class Message(UUIDModel):
    """A single message within a thread."""

    thread = models.ForeignKey(MessageThread, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='sent_messages',
    )
    content = models.TextField()
    sent_at = models.DateTimeField(default=timezone.now)
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'alms_messages'
        ordering = ['sent_at']
        indexes = [
            models.Index(fields=['thread', 'sent_at']),
            models.Index(fields=['thread', 'is_read']),
        ]

    def __str__(self):
        return f'{self.sender.email}: {self.content[:50]}'
