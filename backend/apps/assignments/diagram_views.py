import io
import logging
from decimal import Decimal

from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.courses.models import Course
from utils.permissions import IsGuide, IsStudent
from utils.throttles import FileUploadThrottle
from utils.response import (
    created_response,
    error_response,
    forbidden_response,
    not_found_response,
    success_response,
)
from utils.storage_utils import generate_signed_url, upload_file_to_gcs

from .models import DEFAULT_DIAGRAM_DIMENSIONS, DiagramEvaluation, DiagramSubmission

logger = logging.getLogger(__name__)


def _validate_dimensions(dimensions: dict):
    if not dimensions:
        return None, 'Evaluation dimensions cannot be empty.'
    if len(dimensions) > 8:
        return None, 'Maximum 8 evaluation dimensions allowed.'
    total = sum(int(v) for v in dimensions.values())
    if total != 100:
        return None, f'Evaluation dimension weights must sum to 100. Current sum: {total}.'
    for key, val in dimensions.items():
        if not isinstance(key, str) or not key.strip():
            return None, 'Dimension names must be non-empty strings.'
        try:
            iv = int(val)
        except (TypeError, ValueError):
            return None, f'Weight for "{key}" must be a positive integer.'
        if iv <= 0:
            return None, f'Weight for "{key}" must be a positive integer.'
    return dimensions, None


class DiagramEvaluationListCreateView(APIView):
    """
    GET  /api/v1/assignments/diagrams/?course_id=<uuid>
    POST /api/v1/assignments/diagrams/
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, JSONParser]

    def get(self, request):
        course_id = request.query_params.get('course_id')
        if not course_id:
            return error_response('course_id is required.')

        user = request.user
        try:
            if user.is_guide:
                course = Course.objects.get(id=course_id, course_guides__guide=user)
                tasks = DiagramEvaluation.objects.filter(course=course).order_by('-created_at')
            elif user.is_student:
                course = Course.objects.get(id=course_id, course_students__student=user)
                tasks = DiagramEvaluation.objects.filter(course=course).order_by('-created_at')
            else:
                return forbidden_response()
        except Course.DoesNotExist:
            return not_found_response('Course')

        payload = []
        for t in tasks:
            row = {
                'id': str(t.id),
                'title': t.title,
                'question_text': t.question_text,
                'max_marks': t.max_marks,
                'deadline': t.deadline.isoformat(),
                'marks_visible': t.marks_visible,
                'ai_model': t.ai_model,
                'evaluation_dimensions': t.evaluation_dimensions,
            }
            if user.is_guide:
                row['submission_count'] = t.submissions.count()
            payload.append(row)

        return success_response(data={'tasks': payload})

    def post(self, request):
        if not request.user.is_guide:
            return forbidden_response('Guide access required.')

        data = request.data
        course_id = data.get('course_id')
        if not course_id:
            return error_response('course_id is required.')

        try:
            course = Course.objects.get(
                id=course_id, course_guides__guide=request.user, is_active=True
            )
        except Course.DoesNotExist:
            return not_found_response('Course')

        dims = data.get('evaluation_dimensions') or DEFAULT_DIAGRAM_DIMENSIONS.copy()
        if isinstance(dims, str):
            import json
            dims = json.loads(dims)
        dims, err = _validate_dimensions(dims)
        if err:
            return error_response(err)

        deadline_raw = data.get('deadline')
        deadline = parse_datetime(deadline_raw) if deadline_raw else None
        if not deadline:
            return error_response('Valid deadline is required.')

        task = DiagramEvaluation.objects.create(
            course=course,
            created_by=request.user,
            title=data.get('title', '')[:500],
            question_text=data.get('question_text', ''),
            max_marks=int(data.get('max_marks', 20)),
            deadline=deadline,
            ai_model=data.get('ai_model', 'gemini')[:20],
            evaluation_dimensions=dims,
        )

        qimg = request.FILES.get('question_image')
        if qimg:
            path = f'diagrams/questions/{course.organisation_id}/{task.id}/{qimg.name}'
            upload_file_to_gcs(io.BytesIO(qimg.read()), path, qimg.content_type or 'image/jpeg')
            task.question_image_gcs_path = path
            task.save(update_fields=['question_image_gcs_path'])

        return created_response(
            data={'task_id': str(task.id)},
            message='Diagram evaluation task created.',
        )


class ToggleDiagramMarksView(APIView):
    """PATCH /api/v1/assignments/diagrams/<uuid>/toggle-marks/"""

    permission_classes = [IsAuthenticated, IsGuide]

    def patch(self, request, task_id):
        try:
            task = DiagramEvaluation.objects.get(
                id=task_id, course__course_guides__guide=request.user
            )
        except DiagramEvaluation.DoesNotExist:
            return not_found_response('Diagram task')

        task.marks_visible = not task.marks_visible
        task.save(update_fields=['marks_visible'])
        return success_response(data={'marks_visible': task.marks_visible})


class DiagramTaskSubmissionsView(APIView):
    """GET /api/v1/assignments/diagrams/<task_id>/submissions/ — guide only."""

    permission_classes = [IsAuthenticated, IsGuide]

    def get(self, request, task_id):
        try:
            task = DiagramEvaluation.objects.get(
                id=task_id, course__course_guides__guide=request.user
            )
        except DiagramEvaluation.DoesNotExist:
            return not_found_response('Diagram task')

        subs = (
            DiagramSubmission.objects.filter(diagram_task=task)
            .select_related('student')
            .order_by('-submitted_at')
        )
        rows = []
        for s in subs:
            signed_urls = []
            for p in s.gcs_paths:
                try:
                    signed_urls.append(generate_signed_url(p, expiration_seconds=3600))
                except Exception:
                    signed_urls.append('')
            rows.append({
                'submission_id': str(s.id),
                'student_name': s.student.full_name,
                'student_email': s.student.email,
                'student_photo': s.student.profile_photo_url,
                'status': s.status,
                'submitted_at': s.submitted_at.isoformat(),
                'total_score': float(s.total_score) if s.total_score is not None else None,
                'effective_score': float(s.effective_score) if s.effective_score is not None else None,
                'score_breakdown': s.score_breakdown,
                'feedback': s.feedback,
                'covered_aspects': s.covered_aspects,
                'missing_aspects': s.missing_aspects,
                'score_override': float(s.score_override) if s.score_override is not None else None,
                'override_note': s.override_note,
                'gcs_paths': s.gcs_paths,
                'signed_image_urls': signed_urls,
            })
        return success_response(data={'submissions': rows, 'task_title': task.title})


class DiagramSubmissionView(APIView):
    """POST /api/v1/assignments/diagrams/<uuid>/submit/"""

    permission_classes = [IsAuthenticated, IsStudent]
    parser_classes = [MultiPartParser]
    throttle_classes = [FileUploadThrottle]

    def post(self, request, task_id):
        try:
            task = DiagramEvaluation.objects.get(
                id=task_id, course__course_students__student=request.user
            )
        except DiagramEvaluation.DoesNotExist:
            return not_found_response('Diagram task')

        if timezone.now() > task.deadline:
            return error_response('Deadline has passed.')

        if DiagramSubmission.objects.filter(diagram_task=task, student=request.user).exists():
            return error_response('Already submitted.')

        images = []
        gcs_paths = []
        page = 1
        while page <= 3:
            img_file = request.FILES.get(f'image_{page}')
            if not img_file:
                break
            img_bytes = img_file.read()
            gcs_path = (
                f'diagrams/{task.course.organisation_id}/{task.id}/'
                f'{request.user.id}_p{page}_{img_file.name}'
            )
            upload_file_to_gcs(io.BytesIO(img_bytes), gcs_path, img_file.content_type or 'image/jpeg')
            gcs_paths.append(gcs_path)
            images.append(img_bytes)
            page += 1

        if not images:
            return error_response('At least one diagram image is required.')

        sub = DiagramSubmission.objects.create(
            diagram_task=task,
            student=request.user,
            gcs_paths=gcs_paths,
            status=DiagramSubmission.Status.PENDING,
        )

        from apps.assignments.diagram_tasks import process_diagram_submission_task
        process_diagram_submission_task.delay(str(sub.id))

        return created_response(
            data={
                'submission_id': str(sub.id),
                'status': sub.status,
            },
            message='Diagram submitted. AI evaluation is in progress — results ready shortly.',
        )


class DiagramSubmissionStatusView(APIView):
    """GET /api/v1/assignments/diagrams/submissions/<uuid>/status/"""

    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request, submission_id):
        try:
            sub = DiagramSubmission.objects.select_related('diagram_task').get(
                id=submission_id, student=request.user
            )
        except DiagramSubmission.DoesNotExist:
            return not_found_response('Diagram submission')

        return success_response(data={
            'submission_id': str(sub.id),
            'status': sub.status,
            'has_results': sub.status == DiagramSubmission.Status.EVALUATED,
        })


class DiagramSubmissionDetailView(APIView):
    """
    GET /api/v1/assignments/diagrams/submissions/<uuid>/
    Student: own submission; Guide: submissions in their course.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, submission_id):
        try:
            sub = DiagramSubmission.objects.select_related(
                'diagram_task', 'diagram_task__course', 'student'
            ).get(id=submission_id)
        except DiagramSubmission.DoesNotExist:
            return not_found_response('Diagram submission')

        task = sub.diagram_task
        if request.user.is_student:
            if sub.student_id != request.user.id:
                return forbidden_response()
        elif request.user.is_guide:
            if not task.course.course_guides.filter(guide=request.user).exists():
                return forbidden_response()
        else:
            return forbidden_response()

        signed = []
        for p in sub.gcs_paths:
            try:
                signed.append(generate_signed_url(p, expiration_seconds=3600))
            except Exception:
                signed.append('')

        data = {
            'submission_id': str(sub.id),
            'status': sub.status,
            'submitted_at': sub.submitted_at.isoformat(),
            'score_breakdown': sub.score_breakdown,
            'feedback': sub.feedback,
            'covered_aspects': sub.covered_aspects,
            'missing_aspects': sub.missing_aspects,
            'diagram_title': task.title,
            'max_marks': task.max_marks,
            'signed_image_urls': signed,
        }

        hide_marks = (
            request.user.is_student
            and not task.marks_visible
        )
        data['marks_hidden'] = hide_marks
        if hide_marks:
            data['total_score'] = None
            data['effective_score'] = None
            data['score_breakdown'] = None
        else:
            data['total_score'] = float(sub.total_score) if sub.total_score is not None else None
            eff = sub.effective_score
            data['effective_score'] = float(eff) if eff is not None else None

        if request.user.is_guide:
            data['score_override'] = float(sub.score_override) if sub.score_override is not None else None
            data['override_note'] = sub.override_note
            data['student_name'] = sub.student.full_name

        return success_response(data=data)
