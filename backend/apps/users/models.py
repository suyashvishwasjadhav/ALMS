from django.db import models
from django.utils import timezone
from utils.base_models import UUIDModel


class GuideProfile(UUIDModel):
    user = models.OneToOneField(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='guide_profile',
    )
    department = models.CharField(max_length=255, blank=True, null=True)
    added_at = models.DateTimeField(default=timezone.now)
    added_by = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='guides_added',
    )

    class Meta:
        db_table = 'alms_guide_profiles'

    def __str__(self):
        return f'Guide: {self.user.email}'


class StudentProfile(UUIDModel):
    user = models.OneToOneField(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='student_profile',
    )
    roll_number = models.CharField(max_length=100, blank=True, null=True)
    batch = models.CharField(max_length=100, blank=True, null=True)
    added_at = models.DateTimeField(default=timezone.now)
    added_by = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='students_added',
    )

    class Meta:
        db_table = 'alms_student_profiles'

    def __str__(self):
        return f'Student: {self.user.email}'


class CustomColumn(UUIDModel):
    class TargetType(models.TextChoices):
        GUIDE = 'guide', 'Guide'
        STUDENT = 'student', 'Student'

    organisation = models.ForeignKey(
        'organisations.Organisation',
        on_delete=models.CASCADE,
        related_name='custom_columns',
    )
    name = models.CharField(max_length=100)
    target_type = models.CharField(max_length=10, choices=TargetType.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'alms_custom_columns'
        unique_together = ['organisation', 'name', 'target_type']
        ordering = ['display_order', 'created_at']

    def __str__(self):
        return f'{self.name} ({self.target_type}) — {self.organisation.name}'


class CustomColumnValue(UUIDModel):
    column = models.ForeignKey(CustomColumn, on_delete=models.CASCADE, related_name='values')
    user = models.ForeignKey(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='custom_column_values',
    )
    value = models.CharField(max_length=500, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'alms_custom_column_values'
        unique_together = ['column', 'user']

    def __str__(self):
        return f'{self.column.name}: {self.value} (user={self.user.email})'
