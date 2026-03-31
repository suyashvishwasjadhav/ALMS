from django.db import models
from django.utils import timezone
from utils.base_models import UUIDModel, TimestampedModel


class Course(TimestampedModel):
    """
    A course links Guides (instructors) to Students within an organisation.
    created_at / updated_at / id are provided by TimestampedModel.
    """
    name = models.CharField(max_length=255, db_index=True)
    description = models.TextField(blank=True, null=True)
    organisation = models.ForeignKey(
        'organisations.Organisation',
        on_delete=models.CASCADE,
        related_name='courses',
    )
    guides = models.ManyToManyField(
        'authentication.User',
        through='CourseGuide',
        through_fields=('course', 'guide'),
        related_name='courses_as_guide',
        blank=True,
    )
    students = models.ManyToManyField(
        'authentication.User',
        through='CourseStudent',
        through_fields=('course', 'student'),
        related_name='courses_as_student',
        blank=True,
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'alms_courses'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.name} ({self.organisation.name})'

    @property
    def guide_count(self):
        return self.guides.count()

    @property
    def student_count(self):
        return self.students.count()


class CourseGuide(UUIDModel):
    """Junction table: Course ↔ Guide."""
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='course_guides')
    guide = models.ForeignKey(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='guide_courses',
        limit_choices_to={'role': 'guide'},
    )
    assigned_at = models.DateTimeField(default=timezone.now)
    assigned_by = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='guide_assignments_made',
    )

    class Meta:
        db_table = 'alms_course_guides'
        unique_together = ['course', 'guide']

    def __str__(self):
        return f'{self.guide.full_name} → {self.course.name}'


class CourseStudent(UUIDModel):
    """Junction table: Course ↔ Student."""
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='course_students')
    student = models.ForeignKey(
        'authentication.User',
        on_delete=models.CASCADE,
        related_name='student_courses',
        limit_choices_to={'role': 'student'},
    )
    enrolled_at = models.DateTimeField(default=timezone.now)
    enrolled_by = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='student_enrolments_made',
    )

    class Meta:
        db_table = 'alms_course_students'
        unique_together = ['course', 'student']

    def __str__(self):
        return f'{self.student.full_name} → {self.course.name}'
