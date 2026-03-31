import uuid
from django.db import models
from django.utils import timezone


class UUIDModel(models.Model):
    """Abstract base: UUID primary key only."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TimestampedModel(UUIDModel):
    """Abstract base: UUID primary key + created_at + updated_at."""
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
