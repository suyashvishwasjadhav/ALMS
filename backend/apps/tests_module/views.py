import io
import uuid as _uuid
from decimal import Decimal

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.courses.models import Course
from utils.permissions import IsGuide, IsStudent
from utils.response import (created_response, error_response, forbidden_response,
                            not_found_response, success_response)
from utils.throttles import AIQueryThrottle
from utils.storage_utils import upload_file_to_gcs
from utils.text_extraction import extract_text_from_bytes

from .models import Test, TestAnswer, TestAttempt, TestQuestion
from .scorer import score_mcq_attempt
from .serializers import (AllowStudentRetakeSerializer, GenerateTestSerializer,
                          SubmitTestSerializer, TestAttemptResultSerializer,
                          TestListSerializer, TestQuestionSerializer,
                          TestQuestionWithAnswerSerializer)
from .tasks import generate_test_task, score_subjective_task


class GenerateTestView(APIView):
    permission_classes = [IsAuthenticated, IsGuide]
    parser_classes = [MultiPartParser, JSONParser]
    throttle_classes = [AIQueryThrottle]

    def post(self, request):
        serializer = GenerateTestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            course = Course.objects.get(id=data['course_id'], course_guides__guide=request.user, is_active=True)
        except Course.DoesNotExist:
            return not_found_response('Course')

        source_gcs_path = ''
        if data['source_type'] == 'topic':
            topic = (data.get('topic') or '').strip()
            if not topic:
                return error_response('topic is required when source_type=topic.')
            source_text = topic
        else:
            doc_file = request.FILES.get('document')
            if not doc_file:
                return error_response('document file is required when source_type=document.')
            file_bytes = doc_file.read()
            ext = doc_file.name.rsplit('.', 1)[-1].lower() if '.' in doc_file.name else ''
            file_type = {'pdf': 'pdf', 'docx': 'docx', 'doc': 'docx', 'pptx': 'pptx', 'xlsx': 'xlsx'}.get(ext, 'other')
            source_text = extract_text_from_bytes(file_bytes, file_type)
            if not source_text.strip():
                return error_response('Could not extract text from the uploaded document.')
            # Note: "gcs_path" naming is legacy; storage utils currently use MinIO.
            source_gcs_path = f'test_sources/{course.organisation_id}/{_uuid.uuid4()}/{doc_file.name}'
            upload_file_to_gcs(io.BytesIO(file_bytes), source_gcs_path, doc_file.content_type)

        test = Test.objects.create(
            course=course,
            created_by=request.user,
            title=data['title'],
            test_type=data['test_type'],
            difficulty=data['difficulty'],
            delivery_mode=data['delivery_mode'],
            time_limit_minutes=data['time_limit_minutes'],
            total_marks=0,
            is_published=False,
            source_topic=data.get('topic', ''),
            source_material_gcs=source_gcs_path,
        )

        task_id = str(_uuid.uuid4())
        cache.set(f'test_generation_{task_id}', {'status': 'pending', 'test_id': str(test.id)}, timeout=900)
        generate_test_task.delay(
            task_id=task_id,
            source_text=source_text,
            test_type=data['test_type'],
            count=data['question_count'],
            difficulty=data['difficulty'],
            marks_per_q=data['marks_per_question'],
            ai_model=data['ai_model'],
            test_id=str(test.id),
        )

        return created_response(
            data={'test_id': str(test.id), 'task_id': task_id},
            message='Question generation started. Poll generation status for progress.',
        )


class TestGenerationStatusView(APIView):
    permission_classes = [IsAuthenticated, IsGuide]

    def get(self, request, task_id):
        result = cache.get(f'test_generation_{task_id}')
        if not result:
            return error_response('Generation task not found or expired.', status=404)
        return success_response(data=result)


class TestListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        course_id = request.query_params.get('course_id')
        if not course_id:
            return error_response('course_id is required.')
        user = request.user
        try:
            if user.is_guide:
                course = Course.objects.get(id=course_id, course_guides__guide=user)
                tests = Test.objects.filter(course=course)
            elif user.is_student:
                course = Course.objects.get(id=course_id, course_students__student=user)
                tests = Test.objects.filter(course=course, is_published=True)
            else:
                return forbidden_response()
        except Course.DoesNotExist:
            return not_found_response('Course')
        return success_response(data={'tests': TestListSerializer(tests, many=True).data})


class TestDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, test_id):
        try:
            test = Test.objects.prefetch_related('questions').get(id=test_id)
        except Test.DoesNotExist:
            return not_found_response('Test')

        user = request.user
        if user.is_student:
            if not test.is_published:
                return forbidden_response('Test is not published yet.')
            if not test.course.course_students.filter(student=user).exists():
                return forbidden_response()
            questions = TestQuestionSerializer(test.questions.all(), many=True).data
        elif user.is_guide:
            if not test.course.course_guides.filter(guide=user).exists():
                return forbidden_response()
            questions = TestQuestionWithAnswerSerializer(test.questions.all(), many=True).data
        else:
            return forbidden_response()

        return success_response(data={'test': TestListSerializer(test).data, 'questions': questions})


class TestUpdateView(APIView):
    permission_classes = [IsAuthenticated, IsGuide]

    def patch(self, request, test_id):
        try:
            test = Test.objects.get(id=test_id, created_by=request.user)
        except Test.DoesNotExist:
            return not_found_response('Test')

        if test.is_published:
            return error_response('Cannot edit a published test. Unpublish it first.')

        if 'title' in request.data:
            test.title = request.data['title']
        if 'time_limit_minutes' in request.data:
            try:
                test.time_limit_minutes = int(request.data['time_limit_minutes'])
            except Exception:
                return error_response('Invalid time_limit_minutes value.')
        if 'delivery_mode' in request.data:
            mode = request.data['delivery_mode']
            if mode not in ('normal', 'proctor'):
                return error_response('Invalid delivery_mode.')
            test.delivery_mode = mode
        save_fields = ['title', 'time_limit_minutes']
        if 'delivery_mode' in request.data:
            save_fields.append('delivery_mode')
        test.save(update_fields=save_fields)

        if 'questions' in request.data:
            for q_data in request.data['questions']:
                try:
                    q = TestQuestion.objects.get(id=q_data['id'], test=test)
                except TestQuestion.DoesNotExist:
                    continue
                q.question_text = q_data.get('question_text', q.question_text)
                q.marks = q_data.get('marks', q.marks)
                q.option_a = q_data.get('option_a', q.option_a)
                q.option_b = q_data.get('option_b', q.option_b)
                q.option_c = q_data.get('option_c', q.option_c)
                q.option_d = q_data.get('option_d', q.option_d)
                q.correct_option = q_data.get('correct_option', q.correct_option)
                q.model_answer = q_data.get('model_answer', q.model_answer)
                q.save()

        test.total_marks = sum(test.questions.values_list('marks', flat=True))
        test.save(update_fields=['total_marks'])
        return success_response(data={'test': TestListSerializer(test).data}, message='Test updated successfully.')


class PublishTestView(APIView):
    permission_classes = [IsAuthenticated, IsGuide]

    def patch(self, request, test_id):
        try:
            test = Test.objects.get(id=test_id, created_by=request.user)
        except Test.DoesNotExist:
            return not_found_response('Test')
        test.is_published = not test.is_published
        test.save(update_fields=['is_published'])
        return success_response(data={'is_published': test.is_published})


class DeleteTestView(APIView):
    permission_classes = [IsAuthenticated, IsGuide]

    def delete(self, request, test_id):
        try:
            test = Test.objects.get(id=test_id, created_by=request.user)
        except Test.DoesNotExist:
            return not_found_response('Test')
        if test.is_published:
            return error_response('Cannot delete a published test. Unpublish it first.')
        test.delete()
        return success_response(message='Test deleted.')


class StartTestAttemptView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def post(self, request, test_id):
        try:
            test = Test.objects.prefetch_related('questions').get(
                id=test_id, is_published=True, course__course_students__student=request.user
            )
        except Test.DoesNotExist:
            return not_found_response('Test')

        if test.start_time and timezone.now() < test.start_time:
            return error_response('Test has not started yet.')
        if test.end_time and timezone.now() > test.end_time:
            return error_response('Test window has ended.')

        in_progress = (
            TestAttempt.objects.filter(
                test=test,
                student=request.user,
                status=TestAttempt.AttemptStatus.IN_PROGRESS,
            )
            .order_by('-attempt_number')
            .first()
        )
        if in_progress:
            attempt = in_progress
        else:
            if TestAttempt.objects.filter(test=test, student=request.user).exists():
                return error_response(
                    'You already submitted this test. Ask your guide to allow a new attempt if you need to retake it.'
                )
            attempt = TestAttempt.objects.create(
                test=test,
                student=request.user,
                attempt_number=1,
                status=TestAttempt.AttemptStatus.IN_PROGRESS,
            )

        return created_response(data={
            'attempt_id': str(attempt.id),
            'attempt_number': attempt.attempt_number,
            'test_id': str(test.id),
            'requires_proctoring': test.delivery_mode == Test.DeliveryMode.PROCTOR,
            'time_limit_minutes': test.time_limit_minutes,
        })


class AllowStudentRetakeView(APIView):
    """
    Guide opens a new in-progress attempt for a student who has already submitted.
    The next attempt_number is max+1 so results can show Attempt 1, Attempt 2, etc.
    """
    permission_classes = [IsAuthenticated, IsGuide]

    def post(self, request, test_id):
        serializer = AllowStudentRetakeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        student_id = serializer.validated_data['student_id']

        try:
            test = Test.objects.select_related('course').get(id=test_id, created_by=request.user)
        except Test.DoesNotExist:
            return not_found_response('Test')

        if not test.is_published:
            return error_response('Publish the test before allowing a new student attempt.')

        sid = str(student_id)
        if not test.course.course_students.filter(student_id=sid).exists():
            return error_response('That student is not enrolled in this course.')

        with transaction.atomic():
            if TestAttempt.objects.filter(
                test=test,
                student_id=sid,
                status=TestAttempt.AttemptStatus.IN_PROGRESS,
            ).exists():
                return error_response(
                    'This student already has an in-progress attempt. '
                    'They must submit or finish before another retake can be opened.'
                )

            last = (
                TestAttempt.objects.filter(test=test, student_id=sid)
                .order_by('-attempt_number')
                .select_for_update()
                .first()
            )
            if not last:
                return error_response('This student has not started this test yet — no retake needed.')
            if last.status not in (
                TestAttempt.AttemptStatus.SUBMITTED,
                TestAttempt.AttemptStatus.AUTO_SUBMITTED,
            ):
                return error_response('Only completed attempts can be followed by a new attempt.')

            attempt = TestAttempt.objects.create(
                test=test,
                student_id=sid,
                attempt_number=last.attempt_number + 1,
                status=TestAttempt.AttemptStatus.IN_PROGRESS,
            )

        return created_response(
            data={
                'attempt_id': str(attempt.id),
                'attempt_number': attempt.attempt_number,
            },
            message=(
                f'Attempt {attempt.attempt_number} is now open for this student. '
                'They can start the test again from their dashboard.'
            ),
        )


class SubmitTestAttemptView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def post(self, request, attempt_id):
        serializer = SubmitTestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        answers = serializer.validated_data.get('answers', [])

        try:
            attempt = TestAttempt.objects.select_related('test').get(
                id=attempt_id, student=request.user, status=TestAttempt.AttemptStatus.IN_PROGRESS
            )
        except TestAttempt.DoesNotExist:
            return not_found_response('Active test attempt')

        time_limit_seconds = attempt.test.time_limit_minutes * 60
        elapsed = (timezone.now() - attempt.started_at).total_seconds()
        if elapsed > time_limit_seconds + 30:
            attempt.status = TestAttempt.AttemptStatus.AUTO_SUBMITTED
        else:
            attempt.status = TestAttempt.AttemptStatus.SUBMITTED
        attempt.submitted_at = timezone.now()
        attempt.save(update_fields=['status', 'submitted_at'])

        with transaction.atomic():
            for item in answers:
                q_id = item.get('question_id')
                if not q_id:
                    continue
                try:
                    question = TestQuestion.objects.get(id=q_id, test=attempt.test)
                except TestQuestion.DoesNotExist:
                    continue
                TestAnswer.objects.update_or_create(
                    attempt=attempt,
                    question=question,
                    defaults={
                        'selected_option': (item.get('selected_option') or '').strip().upper()[:1],
                        'text_answer': (item.get('text_answer') or '').strip(),
                    },
                )

        if attempt.test.test_type == Test.TestType.MCQ:
            total_score = score_mcq_attempt(attempt)
            attempt.score = total_score
            percentage = (total_score / attempt.test.total_marks * 100) if attempt.test.total_marks > 0 else Decimal('0')
            attempt.percentage = percentage.quantize(Decimal('0.01'))
            attempt.save(update_fields=['score', 'percentage'])
            return success_response(
                data={'result': TestAttemptResultSerializer(attempt).data},
                message='Test submitted and scored.',
            )

        score_subjective_task.delay(str(attempt.id))
        return success_response(
            data={'attempt_id': str(attempt.id), 'status': attempt.status},
            message='Test submitted. Results will be available shortly.',
        )


class TestAttemptResultView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request, attempt_id):
        try:
            attempt = TestAttempt.objects.select_related('test').get(id=attempt_id, student=request.user)
        except TestAttempt.DoesNotExist:
            return not_found_response('Test attempt')
        return success_response(data={'result': TestAttemptResultSerializer(attempt).data})


class GuideTestResultsView(APIView):
    permission_classes = [IsAuthenticated, IsGuide]

    def get(self, request, test_id):
        try:
            test = Test.objects.get(id=test_id, created_by=request.user)
        except Test.DoesNotExist:
            return not_found_response('Test')

        attempts = (
            TestAttempt.objects.filter(test=test)
            .select_related('student')
            .order_by('student_id', '-attempt_number')
        )
        rows = [{
            'attempt_id': str(a.id),
            'attempt_number': a.attempt_number,
            'student_id': str(a.student.id),
            'student_name': a.student.full_name,
            'student_email': a.student.email,
            'status': a.status,
            'score': float(a.score) if a.score is not None else None,
            'percentage': float(a.percentage) if a.percentage is not None else None,
            'started_at': a.started_at.isoformat() if a.started_at else None,
            'submitted_at': a.submitted_at.isoformat() if a.submitted_at else None,
        } for a in attempts]
        return success_response(data={'test': TestListSerializer(test).data, 'attempts': rows})
