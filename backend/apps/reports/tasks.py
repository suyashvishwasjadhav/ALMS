"""Celery tasks for async report generation (Phase 14)."""
import io
import logging
import uuid as _uuid

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=2, default_retry_delay=15, queue='default')
def generate_student_report_task(
    self,
    student_id: str,
    course_id: str,
    org_name: str,
    include_ai_summary: bool,
    fmt: str,
    job_id: str,
):
    """Generates a PDF/CSV student report and stores the result in cache."""
    from django.core.cache import cache
    from django.contrib.auth import get_user_model
    from apps.courses.models import Course
    from apps.reports.views import _aggregate_student_performance
    from utils.report_generator import generate_student_report_pdf, generate_csv_grade_sheet
    from utils.storage_utils import upload_file_to_gcs, generate_signed_url
    from utils.ai_clients import call_ai

    User = get_user_model()

    try:
        student = User.objects.get(id=student_id)
        course = Course.objects.get(id=course_id)
        data = _aggregate_student_performance(student, course)

        if include_ai_summary:
            try:
                prompt = (
                    f'Write a 3-sentence academic performance summary for '
                    f'{data["student_name"]} in {course.name}. '
                    f'Overall grade: {data["grade"]} ({data["overall_percentage"]}%). '
                    f'Be concise and professional.'
                )
                data['ai_summary'] = call_ai(prompt, provider='gemini')
            except Exception:
                data['ai_summary'] = ''

        if fmt == 'pdf':
            raw = generate_student_report_pdf(
                data, org_name, course.name,
                course_obj=course, student_obj=student,
            )
            ctype = 'application/pdf'
            ext = 'pdf'
        else:
            course_data = {'course_name': course.name, 'students': [data]}
            raw = generate_csv_grade_sheet(course_data)
            ctype = 'text/csv'
            ext = 'csv'

        gcs_path = f'reports/{course.id}/{student.id}_{_uuid.uuid4().hex[:8]}_report.{ext}'
        upload_file_to_gcs(
            io.BytesIO(raw if isinstance(raw, bytes) else raw.encode()),
            gcs_path, ctype,
        )
        signed_url = generate_signed_url(gcs_path, expiration_seconds=3600)

        cache.set(
            f'report_job_{job_id}',
            {'status': 'done', 'download_url': signed_url, 'format': fmt},
            timeout=4200,
        )

    except Exception as exc:
        logger.exception('Report generation failed for job %s: %s', job_id, exc)
        cache.set(
            f'report_job_{job_id}',
            {'status': 'error', 'message': str(exc)},
            timeout=300,
        )
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=2, default_retry_delay=15, queue='default')
def generate_course_grade_sheet_task(
    self,
    course_id: str,
    org_name: str,
    fmt: str,
    job_id: str,
):
    """Generates a PDF/CSV course grade sheet for all enrolled students."""
    from django.core.cache import cache
    from apps.courses.models import Course
    from django.contrib.auth import get_user_model
    from apps.reports.views import _aggregate_student_performance
    from utils.report_generator import generate_course_grade_sheet_pdf, generate_csv_grade_sheet
    from utils.storage_utils import upload_file_to_gcs, generate_signed_url

    User = get_user_model()

    try:
        course = Course.objects.get(id=course_id)
        students = User.objects.filter(
            student_courses__course=course, role='student', is_active=True
        ).order_by('full_name')

        course_data = {
            'course_name': course.name,
            'students': [_aggregate_student_performance(s, course) for s in students],
        }

        if fmt == 'pdf':
            raw = generate_course_grade_sheet_pdf(course_data, org_name)
            ctype = 'application/pdf'
            ext = 'pdf'
        else:
            raw = generate_csv_grade_sheet(course_data)
            ctype = 'text/csv'
            ext = 'csv'

        gcs_path = f'reports/{course.id}/grade_sheet_{_uuid.uuid4().hex[:8]}.{ext}'
        upload_file_to_gcs(
            io.BytesIO(raw if isinstance(raw, bytes) else raw.encode()),
            gcs_path, ctype,
        )
        signed_url = generate_signed_url(gcs_path, expiration_seconds=3600)

        cache.set(
            f'report_job_{job_id}',
            {'status': 'done', 'download_url': signed_url, 'format': fmt},
            timeout=4200,
        )

    except Exception as exc:
        logger.exception('Course grade sheet failed for job %s: %s', job_id, exc)
        cache.set(
            f'report_job_{job_id}',
            {'status': 'error', 'message': str(exc)},
            timeout=300,
        )
        raise self.retry(exc=exc)
