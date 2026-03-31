from django.db import models
from utils.base_models import TimestampedModel


class Organisation(TimestampedModel):
    """
    Represents a registered organisation on the ALMS platform.
    Each organisation has exactly one Admin user.
    Guides and Students belong to an organisation via their User.organisation FK.
    """

    name = models.CharField(max_length=255, db_index=True)

    # The admin who registered this organisation
    admin = models.OneToOneField(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='owned_organisation',
        null=True,
        blank=True,
    )

    # Optional: plan type for future monetisation
    plan = models.CharField(
        max_length=20,
        choices=[('free', 'Free'), ('pro', 'Pro'), ('enterprise', 'Enterprise')],
        default='free',
    )

    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'alms_organisations'
        verbose_name = 'Organisation'
        verbose_name_plural = 'Organisations'
        ordering = ['-created_at']

    def __str__(self):
        return self.name

    @property
    def guide_count(self):
        return self.members.filter(role='guide').count()

    @property
    def student_count(self):
        return self.members.filter(role='student').count()
