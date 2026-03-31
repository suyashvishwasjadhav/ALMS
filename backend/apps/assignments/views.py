import io
import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.courses.models import Course
from utils.constants import AssignmentConfig
from utils.pagination import StandardResultsPagination
from utils.permissions import IsGuide, IsStudent
from utils.throttles import FileUploadThrottle
from utils.response import (created_response, error_response, forbidden_response,
                            not_found_response, success_response)
from utils.storage_utils import upload_file_to_gcs

from .models import (Assignment, AssignmentQuestion, EvaluationResult,
                     ExtractedText, PlagiarismFlag, StudentSubmission, SubmissionPage)
from .serializers import (AssignmentCreateSerializer, AssignmentListSerializer,
                          SubmissionDetailSerializer)

logger = logging.getLogger(__name__)


class AssignmentListCreateView(APIView):
    """
    GET  /api/v1/assignments/?course_id=<uuid>   → List assignments
    POST /api/v1/assignments/                    → Create assignment (Guide)
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        course_id = request.query_params.get('course_id')
        if not course_id:
            return error_response('course_id is required.')
        user = request.user
        try:
            if user.is_guide:
                course = Course.objects.get(id=course_id, course_guides__guide=user)
            elif user.is_student:
                course = Course.objects.get(id=course_id, course_students__student=user)
            elif user.is_admin:
                course = Course.objects.get(id=course_id, organisation=user.organisation)
            else:
                return forbidden_response()
        except Course.DoesNotExist:
            return not_found_response('Course')

        assignments = Assignment.objects.filter(course=course).prefetch_related('questions')
        return success_response(data={
            'assignments': AssignmentListSerializer(assignments, many=True).data,
        })

    def post(self, request):
        if not request.user.is_guide:
            return forbidden_response('Guide access required.')

        serializer = AssignmentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            course = Course.objects.get(
                id=data['course_id'], course_guides__guide=request.user, is_active=True
            )
        except Course.DoesNotExist:
            return not_found_response('Course (or you are not assigned to it)')

        with transaction.atomic():
            total_marks = sum(q['marks'] for q in data['questions'])
            assignment = Assignment.objects.create(
                course=course,
                created_by=request.user,
                title=data['title'],
                deadline=data['deadline'],
                total_marks=total_marks,
                evaluation_matrix=data['evaluation_matrix'],
                ai_model=data['ai_model'],
            )
            for idx, q_data in enumerate(data['questions'], start=1):
                AssignmentQuestion.objects.create(
                    assignment=assignment,
                    question_number=q_data.get('question_number', idx),
                    question_text=q_data.get('question_text', ''),
                    marks=q_data['marks'],
                )

        return created_response(
            data={'assignment': AssignmentListSerializer(assignment).data},
            message='Assignment created successfully.',
        )


class SubmissionCreateView(APIView):
    """
    POST /api/v1/assignments/<uuid>/submit/
    Students upload answer images per question. Multipart form with:
      - For each question N: files named 'question_<N>_page_<P>' (P=1,2,3)
    Images are saved to GCS then async processing is dispatched to Celery.
    """
    permission_classes = [IsAuthenticated, IsStudent]
    parser_classes = [MultiPartParser]
    throttle_classes = [FileUploadThrottle]

    def post(self, request, assignment_id):
        try:
            assignment = Assignment.objects.prefetch_related('questions').get(
                id=assignment_id,
                course__course_students__student=request.user,
            )
        except Assignment.DoesNotExist:
            return not_found_response('Assignment')

        if timezone.now() > assignment.deadline:
            return error_response('The submission deadline has passed.')

        if StudentSubmission.objects.filter(assignment=assignment, student=request.user).exists():
            return error_response('You have already submitted this assignment.')

        has_any_image = any(
            request.FILES.get(f'question_{q.question_number}_page_1')
            for q in assignment.questions.all()
        )
        if not has_any_image:
            return error_response('Please upload at least one handwritten image page before submitting.')

        with transaction.atomic():
            submission = StudentSubmission.objects.create(
                assignment=assignment,
                student=request.user,
                status=StudentSubmission.Status.PROCESSING,
            )

            for question in assignment.questions.all():
                page_number = 1
                while page_number <= AssignmentConfig.MAX_PAGES_PER_QUESTION:
                    file_key = f'question_{question.question_number}_page_{page_number}'
                    img_file = request.FILES.get(file_key)
                    if not img_file:
                        break

                    img_bytes = img_file.read()
                    gcs_path = (
                        f'submissions/{assignment.course.organisation_id}/'
                        f'{assignment.id}/{submission.id}/'
                        f'q{question.question_number}_p{page_number}_{img_file.name}'
                    )
                    upload_file_to_gcs(io.BytesIO(img_bytes), gcs_path, img_file.content_type)
                    SubmissionPage.objects.create(
                        submission=submission,
                        question=question,
                        page_number=page_number,
                        gcs_path=gcs_path,
                    )
                    page_number += 1

        from apps.assignments.tasks import process_submission_task
        process_submission_task.delay(str(submission.id))

        return created_response(
            data={
                'submission_id': str(submission.id),
                'status': submission.status,
            },
            message=(
                'Assignment submitted successfully. '
                'Your answers are being extracted and evaluated — '
                'this typically takes 30–90 seconds.'
            ),
        )


class SubmissionStatusView(APIView):
    """GET /api/v1/assignments/submissions/<uuid>/status/ — lightweight poll."""
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request, submission_id):
        try:
            sub = StudentSubmission.objects.only('id', 'status', 'is_plagiarised').get(
                id=submission_id, student=request.user
            )
        except StudentSubmission.DoesNotExist:
            return not_found_response('Submission')

        return success_response(data={
            'submission_id': str(sub.id),
            'status': sub.status,
            'has_results': sub.status in (
                StudentSubmission.Status.EVALUATED,
                StudentSubmission.Status.FLAGGED,
            ),
        })


class SubmissionDetailView(APIView):
    """GET /api/v1/assignments/submissions/<uuid>/ — full submission detail."""
    permission_classes = [IsAuthenticated]

    def get(self, request, submission_id):
        try:
            sub = StudentSubmission.objects.select_related(
                'assignment', 'student'
            ).prefetch_related(
                'evaluations__question', 'extracted_texts__question', 'flags__question'
            ).get(id=submission_id)
        except StudentSubmission.DoesNotExist:
            return not_found_response('Submission')

        user = request.user
        if user.is_student and sub.student != user:
            return forbidden_response()
        if user.is_guide and not sub.assignment.course.course_guides.filter(guide=user).exists():
            return forbidden_response()

        data = SubmissionDetailSerializer(sub).data

        if user.is_student and not sub.assignment.marks_visible:
            data['total_score'] = None
            data['total_score_override'] = None
            data['effective_score'] = None
            for ev in data.get('evaluations', []):
                ev['score'] = None
                ev['score_breakdown'] = None

        return success_response(data={'submission': data})


class AssignmentSubmissionsView(APIView):
    """GET /api/v1/assignments/<uuid>/submissions/ — guide views all submissions."""
    permission_classes = [IsAuthenticated, IsGuide]

    def get(self, request, assignment_id):
        try:
            assignment = Assignment.objects.get(
                id=assignment_id, course__course_guides__guide=request.user
            )
        except Assignment.DoesNotExist:
            return not_found_response('Assignment')

        submissions = StudentSubmission.objects.filter(
            assignment=assignment
        ).select_related('student').prefetch_related(
            'evaluations__question',
            'extracted_texts__question',
            'flags__question',
        ).order_by('-submitted_at')

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(submissions, request)
        data = SubmissionDetailSerializer(page, many=True).data

        return success_response(data={
            'assignment_title': assignment.title,
            'marks_visible': assignment.marks_visible,
            **paginator.get_paginated_response_data(data),
        })


class ToggleMarksVisibilityView(APIView):
    """PATCH /api/v1/assignments/<uuid>/toggle-marks/"""
    permission_classes = [IsAuthenticated, IsGuide]

    def patch(self, request, assignment_id):
        try:
            assignment = Assignment.objects.get(
                id=assignment_id, course__course_guides__guide=request.user
            )
        except Assignment.DoesNotExist:
            return not_found_response('Assignment')

        assignment.marks_visible = not assignment.marks_visible
        assignment.save(update_fields=['marks_visible'])
        return success_response(
            data={'marks_visible': assignment.marks_visible},
            message=f'Marks are now {"visible" if assignment.marks_visible else "hidden"} to students.',
        )


class FlaggedSubmissionsView(APIView):
    """GET /api/v1/assignments/<uuid>/flagged/"""
    permission_classes = [IsAuthenticated, IsGuide]

    def get(self, request, assignment_id):
        try:
            assignment = Assignment.objects.get(
                id=assignment_id, course__course_guides__guide=request.user
            )
        except Assignment.DoesNotExist:
            return not_found_response('Assignment')

        flagged = StudentSubmission.objects.filter(
            assignment=assignment, is_plagiarised=True
        ).prefetch_related('flags__question', 'flags__similar_to_submission', 'student')
        return success_response(data={
            'flagged_submissions': SubmissionDetailSerializer(flagged, many=True).data,
        })


class OverrideScoreView(APIView):
    """PATCH /api/v1/assignments/submissions/<uuid>/override/"""
    permission_classes = [IsAuthenticated, IsGuide]

    def patch(self, request, submission_id):
        try:
            sub = StudentSubmission.objects.select_related('assignment').get(id=submission_id)
        except StudentSubmission.DoesNotExist:
            return not_found_response('Submission')

        if not sub.assignment.course.course_guides.filter(guide=request.user).exists():
            return forbidden_response()

        score = request.data.get('score')
        note = request.data.get('note', '')
        if score is None:
            return error_response('score is required.')

        try:
            sub.total_score_override = Decimal(str(score))
        except Exception:
            return error_response('Invalid score value.')

        sub.override_note = note
        sub.save(update_fields=['total_score_override', 'override_note'])
        return success_response(data={'effective_score': float(sub.effective_score)})


class StudentMySubmissionsView(APIView):
    """GET /api/v1/assignments/<uuid>/my-submission/ — student's own submission."""
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request, assignment_id):
        try:
            sub = StudentSubmission.objects.select_related('assignment').prefetch_related(
                'evaluations__question', 'extracted_texts__question'
            ).get(assignment_id=assignment_id, student=request.user)
        except StudentSubmission.DoesNotExist:
            return success_response(data={'submitted': False})

        data = SubmissionDetailSerializer(sub).data
        if not sub.assignment.marks_visible:
            data['total_score'] = None
            data['total_score_override'] = None
            data['effective_score'] = None
            for ev in data.get('evaluations', []):
                ev['score'] = None
                ev['score_breakdown'] = None

        return success_response(data={'submitted': True, 'submission': data})


class RetryEvaluationView(APIView):
    """POST /api/v1/assignments/submissions/<uuid>/retry/ — guide re-triggers processing."""
    permission_classes = [IsAuthenticated, IsGuide]

    def post(self, request, submission_id):
        try:
            sub = StudentSubmission.objects.select_related('assignment').get(
                id=submission_id,
                assignment__course__course_guides__guide=request.user,
                status=StudentSubmission.Status.ERROR,
            )
        except StudentSubmission.DoesNotExist:
            return not_found_response('Submission in ERROR status')

        sub.status = StudentSubmission.Status.PROCESSING
        sub.save(update_fields=['status'])

        from apps.assignments.tasks import process_submission_task
        process_submission_task.delay(str(sub.id))

        return success_response(message='Re-evaluation started. Check back in 60 seconds.')
