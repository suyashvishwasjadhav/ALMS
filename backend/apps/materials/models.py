from django.db import models
from utils.base_models import UUIDModel


class Material(UUIDModel):
    """
    Represents an uploaded course material file.
    File stored in MinIO. Text extracted and indexed in FAISS for RAG.
    id is provided by UUIDModel.
    """

    class FileType(models.TextChoices):
        PDF  = 'pdf',  'PDF'
        DOCX = 'docx', 'Word Document'
        PPTX = 'pptx', 'PowerPoint'
        XLSX = 'xlsx', 'Excel'
        OTHER = 'other', 'Other'

    course = models.ForeignKey(
        'courses.Course',
        on_delete=models.CASCADE,
        related_name='materials',
    )
    uploaded_by = models.ForeignKey(
        'authentication.User',
        on_delete=models.SET_NULL,
        null=True,
        related_name='uploaded_materials',
    )

    original_filename = models.CharField(max_length=500)
    file_type = models.CharField(max_length=10, choices=FileType.choices, default=FileType.OTHER)
    gcs_path = models.CharField(max_length=1000)
    gcs_signed_url = models.TextField(blank=True)
    file_size_bytes = models.BigIntegerField(default=0)

    extracted_text = models.TextField(blank=True)
    is_indexed = models.BooleanField(default=False)

    ai_summary = models.TextField(blank=True)
    summary_generated_at = models.DateTimeField(null=True, blank=True)

    faiss_index_gcs_path = models.CharField(max_length=1000, blank=True)

    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'alms_materials'
        ordering = ['-uploaded_at']

    def __str__(self):
        return f'{self.original_filename} ({self.course.name})'

    @property
    def file_size_readable(self):
        size = self.file_size_bytes
        if size < 1024:
            return f'{size} B'
        elif size < 1024 ** 2:
            return f'{size / 1024:.1f} KB'
        else:
            return f'{size / (1024 ** 2):.1f} MB'
