from django.db import models
from django.utils import timezone

from utils.base_models import TimestampedModel, UUIDModel


class Assignment(TimestampedModel):
    """
    Created by a guide for a course.
    evaluation_matrix: JSON dict e.g. {"Relevance": 50, "Grammar": 10, "Size": 30, "Uniqueness": 10}
    """
    course = models.ForeignKey('courses.Course', on_delete=models.CASCADE, related_name='assignments')
    created_by = models.ForeignKey(
        'authentication.User', on_delete=models.SET_NULL, null=True, related_name='created_assignments'
    )
    title = models.CharField(max_length=500)
    deadline = models.DateTimeField()
    total_marks = models.PositiveIntegerField(default=0)
    evaluation_matrix = models.JSONField(
        default=dict,
        help_text='Keys: parameter names, Values: integer weights summing to 100',
    )
    ai_model = models.CharField(
        max_length=20,
        choices=[
            ('groq',     'Groq — Llama 3.3-70B (fastest)'),
            ('stepfun',  'StepFun Step 3.5 Flash (reasoning)'),
            ('nemotron', 'NVIDIA Nemotron 3 Super 120B'),
            ('qwen3',    'Qwen 3.6 Plus (1M context)'),
        ],
        default='groq',
    )
    marks_visible = models.BooleanField(default=False)

    class Meta:
        db_table = 'alms_assignments'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['course', '-created_at'], name='idx_assignment_course_date'),
            models.Index(fields=['deadline'], name='idx_assignment_deadline'),
        ]

    def __str__(self):
        return f'{self.title} ({self.course.name})'


class AssignmentQuestion(UUIDModel):
    """Individual question within an assignment."""
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name='questions')
    question_number = models.PositiveIntegerField()
    question_text = models.TextField(blank=True)
    question_image_gcs_path = models.CharField(max_length=1000, blank=True)
    marks = models.PositiveIntegerField(default=10)

    class Meta:
        db_table = 'alms_assignment_questions'
        ordering = ['question_number']

    def __str__(self):
        return f'Q{self.question_number} — {self.assignment.title}'


class StudentSubmission(UUIDModel):
    """One student's submission for an assignment."""

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing OCR/AI'
        EVALUATED = 'evaluated', 'Evaluated'
        FLAGGED = 'flagged', 'Flagged for Review'
        ERROR = 'error', 'Processing Error'

    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name='submissions')
    student = models.ForeignKey(
        'authentication.User', on_delete=models.CASCADE, related_name='assignment_submissions'
    )
    submitted_at = models.DateTimeField(default=timezone.now)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    total_score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    total_score_override = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    override_note = models.TextField(blank=True)
    is_plagiarised = models.BooleanField(default=False)

    class Meta:
        db_table = 'alms_student_submissions'
        unique_together = ['assignment', 'student']
        indexes = [
            models.Index(fields=['assignment', 'student'], name='idx_sub_asgn_student'),
            models.Index(fields=['assignment', 'status'], name='idx_sub_asgn_status'),
            models.Index(fields=['student', '-submitted_at'], name='idx_sub_student_date'),
        ]

    def __str__(self):
        return f'{self.student.full_name} → {self.assignment.title}'

    @property
    def effective_score(self):
        return self.total_score_override if self.total_score_override is not None else self.total_score


class SubmissionPage(UUIDModel):
    """Individual handwritten image uploaded by a student for a specific question."""
    submission = models.ForeignKey(StudentSubmission, on_delete=models.CASCADE, related_name='pages')
    question = models.ForeignKey(AssignmentQuestion, on_delete=models.CASCADE, related_name='pages')
    page_number = models.PositiveIntegerField()
    gcs_path = models.CharField(max_length=1000)
    uploaded_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'alms_submission_pages'
        ordering = ['question__question_number', 'page_number']


class ExtractedText(UUIDModel):
    """OCR-extracted text for a student's answer to one question."""
    submission = models.ForeignKey(StudentSubmission, on_delete=models.CASCADE, related_name='extracted_texts')
    question = models.ForeignKey(AssignmentQuestion, on_delete=models.CASCADE, related_name='extracted_texts')
    raw_text = models.TextField()
    ocr_confidence = models.FloatField(default=0.0)
    extracted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'alms_extracted_texts'
        unique_together = ['submission', 'question']
        indexes = [
            models.Index(fields=['submission', 'question'], name='idx_extracted_sub_q'),
        ]


class EvaluationResult(UUIDModel):
    """AI evaluation result for one student's answer to one question."""
    submission = models.ForeignKey(StudentSubmission, on_delete=models.CASCADE, related_name='evaluations')
    question = models.ForeignKey(AssignmentQuestion, on_delete=models.CASCADE, related_name='evaluations')
    score = models.DecimalField(max_digits=6, decimal_places=2)
    score_breakdown = models.JSONField(default=dict)
    covered_points = models.JSONField(default=list)
    missing_points = models.JSONField(default=list)
    ai_feedback = models.TextField(blank=True)
    ai_model_used = models.CharField(max_length=20)
    evaluated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'alms_evaluation_results'
        unique_together = ['submission', 'question']
        indexes = [
            models.Index(fields=['submission', 'question'], name='idx_eval_sub_q'),
        ]


class PlagiarismFlag(UUIDModel):
    """Records a plagiarism or name-mismatch flag."""

    class FlagType(models.TextChoices):
        NAME_MISMATCH = 'name_mismatch', 'Name Mismatch'
        CROSS_SIMILARITY = 'cross_similarity', 'Cross-Student Similarity'

    submission = models.ForeignKey(StudentSubmission, on_delete=models.CASCADE, related_name='flags')
    flag_type = models.CharField(max_length=20, choices=FlagType.choices)
    question = models.ForeignKey(AssignmentQuestion, on_delete=models.SET_NULL, null=True, blank=True)
    similar_to_submission = models.ForeignKey(
        StudentSubmission, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='similar_flags',
    )
    similarity_score = models.FloatField(null=True, blank=True)
    details = models.TextField(blank=True)
    flagged_at = models.DateTimeField(default=timezone.now)
    resolved = models.BooleanField(default=False)

    class Meta:
        db_table = 'alms_plagiarism_flags'


DEFAULT_DIAGRAM_DIMENSIONS = {
    'Topic Match': 20,
    'Accuracy': 25,
    'Structural Correctness': 25,
    'Visual Quality': 15,
    'Technical Correctness': 15,
}


class DiagramEvaluation(TimestampedModel):
    """
    A diagram evaluation task created by a guide.
    Students submit image(s) of their hand-drawn diagram.
    """

    course = models.ForeignKey(
        'courses.Course', on_delete=models.CASCADE, related_name='diagram_evaluations'
    )
    created_by = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='diagram_tasks',
    )
    title = models.CharField(max_length=500)
    question_text = models.TextField()
    question_image_gcs_path = models.CharField(max_length=1000, blank=True)
    max_marks = models.PositiveIntegerField(default=20)
    deadline = models.DateTimeField()
    marks_visible = models.BooleanField(default=False)
    ai_model = models.CharField(max_length=20, default='gemini')
    evaluation_dimensions = models.JSONField(default=dict)

    class Meta:
        db_table = 'alms_diagram_evaluations'
        indexes = [
            models.Index(fields=['course', '-created_at'], name='idx_diagram_eval_course'),
        ]

    def __str__(self):
        return f'{self.title} (diagram)'


class DiagramSubmission(UUIDModel):
    """One student's diagram submission for a diagram task."""

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        EVALUATED = 'evaluated', 'Evaluated'
        ERROR = 'error', 'Error'

    diagram_task = models.ForeignKey(
        DiagramEvaluation, on_delete=models.CASCADE, related_name='submissions'
    )
    student = models.ForeignKey(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='diagram_submissions',
    )
    submitted_at = models.DateTimeField(default=timezone.now)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING)
    gcs_paths = models.JSONField(default=list)
    total_score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    score_override = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    override_note = models.TextField(blank=True)
    score_breakdown = models.JSONField(default=dict)
    feedback = models.TextField(blank=True)
    covered_aspects = models.JSONField(default=list)
    missing_aspects = models.JSONField(default=list)

    class Meta:
        db_table = 'alms_diagram_submissions'
        unique_together = ['diagram_task', 'student']
        indexes = [
            models.Index(fields=['diagram_task', 'student'], name='idx_diagram_sub_task_stu'),
        ]

    def __str__(self):
        return f'{self.student.full_name} → {self.diagram_task.title}'

    @property
    def effective_score(self):
        if self.score_override is not None:
            return self.score_override
        return self.total_score
