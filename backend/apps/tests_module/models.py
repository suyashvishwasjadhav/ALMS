from django.db import models
from django.utils import timezone

from utils.base_models import TimestampedModel, UUIDModel


class Test(TimestampedModel):
    class TestType(models.TextChoices):
        MCQ = 'mcq', 'Multiple Choice'
        SUBJECTIVE = 'subjective', 'Subjective'

    class Difficulty(models.TextChoices):
        SIMPLE = 'simple', 'Simple'
        MEDIUM = 'medium', 'Medium'
        DIFFICULT = 'difficult', 'Difficult'
        TRICKY = 'tricky', 'Tricky'

    class DeliveryMode(models.TextChoices):
        NORMAL = 'normal', 'Normal'
        PROCTOR = 'proctor', 'Proctored'

    course = models.ForeignKey('courses.Course', on_delete=models.CASCADE, related_name='tests')
    created_by = models.ForeignKey(
        'authentication.User', on_delete=models.SET_NULL, null=True, related_name='created_tests'
    )
    title = models.CharField(max_length=500)
    test_type = models.CharField(max_length=15, choices=TestType.choices)
    difficulty = models.CharField(max_length=10, choices=Difficulty.choices, default=Difficulty.MEDIUM)
    delivery_mode = models.CharField(max_length=10, choices=DeliveryMode.choices, default=DeliveryMode.NORMAL)
    time_limit_minutes = models.PositiveIntegerField(default=30)
    total_marks = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=False)
    source_topic = models.CharField(max_length=500, blank=True)
    source_material_gcs = models.CharField(max_length=1000, blank=True)
    start_time = models.DateTimeField(null=True, blank=True)
    end_time = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'alms_tests'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.title} [{self.test_type}/{self.delivery_mode}]'


class TestQuestion(UUIDModel):
    test = models.ForeignKey(Test, on_delete=models.CASCADE, related_name='questions')
    question_number = models.PositiveIntegerField()
    question_text = models.TextField()
    marks = models.PositiveIntegerField(default=1)
    option_a = models.CharField(max_length=500, blank=True)
    option_b = models.CharField(max_length=500, blank=True)
    option_c = models.CharField(max_length=500, blank=True)
    option_d = models.CharField(max_length=500, blank=True)
    correct_option = models.CharField(
        max_length=1, choices=[('A', 'A'), ('B', 'B'), ('C', 'C'), ('D', 'D')], blank=True
    )
    model_answer = models.TextField(blank=True)

    class Meta:
        db_table = 'alms_test_questions'
        ordering = ['question_number']


class TestAttempt(UUIDModel):
    class AttemptStatus(models.TextChoices):
        IN_PROGRESS = 'in_progress', 'In Progress'
        SUBMITTED = 'submitted', 'Submitted'
        AUTO_SUBMITTED = 'auto_submitted', 'Auto-Submitted (Time Up)'

    test = models.ForeignKey(Test, on_delete=models.CASCADE, related_name='attempts')
    student = models.ForeignKey(
        'authentication.User', on_delete=models.CASCADE, related_name='test_attempts'
    )
    started_at = models.DateTimeField(default=timezone.now)
    submitted_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=AttemptStatus.choices, default=AttemptStatus.IN_PROGRESS)
    score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    attempt_number = models.PositiveIntegerField(default=1)

    class Meta:
        db_table = 'alms_test_attempts'
        constraints = [
            models.UniqueConstraint(
                fields=['test', 'student', 'attempt_number'],
                name='alms_test_attempt_test_student_attempt_num',
            ),
        ]
        indexes = [
            models.Index(fields=['test', 'student']),
            models.Index(fields=['student', 'status']),
        ]


class TestAnswer(UUIDModel):
    """Student's answer to a single test question."""

    attempt = models.ForeignKey(TestAttempt, on_delete=models.CASCADE, related_name='answers')
    question = models.ForeignKey(TestQuestion, on_delete=models.CASCADE, related_name='student_answers')
    selected_option = models.CharField(max_length=1, blank=True)
    text_answer = models.TextField(blank=True)
    is_correct = models.BooleanField(null=True)
    marks_awarded = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    class Meta:
        db_table = 'alms_test_answers'
        unique_together = ['attempt', 'question']
