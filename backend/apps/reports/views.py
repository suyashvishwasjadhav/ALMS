"""
Aggregates student performance across assignments, tests, and diagram evaluations.
"""
import logging
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.assignments.models import DiagramSubmission, StudentSubmission
from apps.courses.models import Course
from apps.tests_module.models import TestAttempt
from utils.ai_clients import call_ai
from utils.pagination import StandardResultsPagination
from utils.throttles import AIQueryThrottle
from utils.permissions import IsGuide
from utils.response import error_response, not_found_response, success_response

User = get_user_model()
logger = logging.getLogger(__name__)


def _percentage_to_grade(pct: float) -> str:
    if pct >= 90:
        return 'A+'
    if pct >= 80:
        return 'A'
    if pct >= 70:
        return 'B'
    if pct >= 60:
        return 'C'
    if pct >= 50:
        return 'D'
    return 'F'


def _aggregate_student_performance(student, course, viewer=None) -> dict:
    assignment_subs = StudentSubmission.objects.filter(
        assignment__course=course, student=student
    ).select_related('assignment').only(
        'id', 'total_score', 'total_score_override', 'status',
        'is_plagiarised', 'submitted_at', 'assignment__title',
        'assignment__total_marks', 'assignment__marks_visible',
    )

    assignment_records = []
    for sub in assignment_subs:
        score = float(sub.effective_score or 0)
        max_score = sub.assignment.total_marks or 1
        visible = sub.assignment.marks_visible
        hide_marks = (
            viewer is not None and getattr(viewer, 'is_student', False)
            and student.id == viewer.id
            and not visible
        )
        pct = round(score / max_score * 100, 1) if max_score > 0 else 0
        assignment_records.append({
            'id': str(sub.id),
            'title': sub.assignment.title,
            'score': None if hide_marks else score,
            'max_marks': max_score,
            'percentage': None if hide_marks else pct,
            'marks_hidden': hide_marks,
            'status': sub.status,
            'is_flagged': sub.is_plagiarised,
            'submitted_at': sub.submitted_at.isoformat(),
        })

    test_attempts = TestAttempt.objects.filter(
        test__course=course,
        student=student,
        status__in=[TestAttempt.AttemptStatus.SUBMITTED, TestAttempt.AttemptStatus.AUTO_SUBMITTED],
    ).select_related('test').only(
        'id', 'score', 'percentage', 'status', 'submitted_at',
        'test__title', 'test__test_type', 'test__delivery_mode', 'test__total_marks',
    )

    test_records = []
    for attempt in test_attempts:
        score = float(attempt.score or 0)
        max_score = attempt.test.total_marks or 1
        pct = float(attempt.percentage) if attempt.percentage is not None else (
            round(score / max_score * 100, 1) if max_score > 0 else 0
        )
        test_records.append({
            'id': str(attempt.id),
            'title': attempt.test.title,
            'type': attempt.test.test_type,
            'mode': attempt.test.delivery_mode,
            'score': score,
            'max_marks': max_score,
            'percentage': pct,
            'submitted_at': attempt.submitted_at.isoformat() if attempt.submitted_at else None,
        })

    diagram_subs = DiagramSubmission.objects.filter(
        diagram_task__course=course, student=student
    ).select_related('diagram_task').only(
        'id', 'total_score', 'score_override', 'status', 'submitted_at',
        'diagram_task__title', 'diagram_task__max_marks', 'diagram_task__marks_visible',
    )

    diagram_records = []
    for sub in diagram_subs:
        eff = sub.effective_score
        score = float(eff) if eff is not None else 0
        max_score = sub.diagram_task.max_marks or 1
        dvis = sub.diagram_task.marks_visible
        hide_d = (
            viewer is not None and getattr(viewer, 'is_student', False)
            and student.id == viewer.id
            and not dvis
        )
        pct = round(score / max_score * 100, 1) if max_score > 0 else 0
        diagram_records.append({
            'id': str(sub.id),
            'title': sub.diagram_task.title,
            'score': None if hide_d else score,
            'max_marks': max_score,
            'percentage': None if hide_d else pct,
            'marks_hidden': hide_d,
            'submitted_at': sub.submitted_at.isoformat(),
        })

    all_scores = (
        [r['percentage'] for r in assignment_records if r['percentage'] is not None]
        + [r['percentage'] for r in test_records]
        + [r['percentage'] for r in diagram_records if r['percentage'] is not None]
    )
    overall_avg = round(sum(all_scores) / len(all_scores), 1) if all_scores else 0
    grade = _percentage_to_grade(overall_avg)

    def _avg(records):
        pcts = [r['percentage'] for r in records if r.get('percentage') is not None]
        if not pcts:
            return None
        return round(sum(pcts) / len(pcts), 1)

    return {
        'student_id': str(student.id),
        'student_name': student.full_name,
        'student_email': student.email,
        'student_photo': student.profile_photo_url or '',
        'overall_percentage': overall_avg,
        'grade': grade,
        'assignments': assignment_records,
        'tests': test_records,
        'diagrams': diagram_records,
        'assignments_avg': _avg(assignment_records),
        'tests_avg': _avg(test_records),
        'diagrams_avg': _avg(diagram_records),
        'total_assessments': len(all_scores),
        'ai_summary': None,
    }


class StudentPerformanceDashboardView(APIView):
    """
    GET /api/v1/reports/performance/?course_id=<uuid>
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
                students_qs = User.objects.filter(
                    student_courses__course=course,
                    role=User.Role.STUDENT,
                    is_active=True,
                ).order_by('full_name').distinct()
            elif user.is_student:
                course = Course.objects.get(id=course_id, course_students__student=user)
                students_qs = User.objects.filter(id=user.id)
            else:
                return error_response('Access denied.', status=403)
        except Course.DoesNotExist:
            return not_found_response('Course')

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(students_qs, request)
        results = [_aggregate_student_performance(s, course, viewer=request.user) for s in page]
        payload = paginator.get_paginated_response_data(results)
        payload['course_name'] = course.name
        return success_response(data=payload)


class StudentAISummaryView(APIView):
    """GET /api/v1/reports/performance/<student_id>/summary/?course_id=<uuid>"""

    permission_classes = [IsAuthenticated, IsGuide]
    throttle_classes = [AIQueryThrottle]

    def get(self, request, student_id):
        course_id = request.query_params.get('course_id')
        if not course_id:
            return error_response('course_id is required.')

        try:
            student = User.objects.get(id=student_id, role=User.Role.STUDENT)
            course = Course.objects.get(id=course_id, course_guides__guide=request.user)
        except (User.DoesNotExist, Course.DoesNotExist):
            return not_found_response('Resource')

        if not Course.objects.filter(
            id=course_id, course_students__student=student
        ).exists():
            return error_response('Student is not enrolled in this course.', status=400)

        performance = _aggregate_student_performance(student, course, viewer=request.user)

        prompt = f"""Generate a concise academic performance summary for a student.

Student: {student.full_name}
Course: {course.name}
Overall Grade: {performance['grade']} ({performance['overall_percentage']}%)

Assessment Breakdown:
- Assignments ({len(performance['assignments'])}): {[f"{a['title']}: {a['percentage']}%" for a in performance['assignments']]}
- Tests ({len(performance['tests'])}): {[f"{t['title']}: {t['percentage']}%" for t in performance['tests']]}
- Diagrams ({len(performance['diagrams'])}): {[f"{d['title']}: {d['percentage']}%" for d in performance['diagrams']]}

Write a 3-4 sentence performance summary covering:
1. Overall performance level and trend
2. Strongest area (highest scoring category)
3. Area needing improvement (lowest scoring)
4. One specific actionable recommendation

Be encouraging but honest. Write in third person."""

        try:
            summary = call_ai(prompt, provider='groq')
            return success_response(data={'summary': summary, 'student_name': student.full_name})
        except Exception as e:
            logger.error('AI summary error: %s', e)
            return error_response('Summary generation failed.', status=500)


import uuid as _uuid
from django.core.cache import cache

from utils.response import created_response


class ExportStudentReportView(APIView):
    """
    POST /api/v1/reports/export/student/
    Dispatches a Celery task and returns a job_id.
    Poll GET /api/v1/reports/export/job/<job_id>/ for the download URL.
    """
    permission_classes = [IsAuthenticated, IsGuide]
    throttle_classes = [AIQueryThrottle]

    def post(self, request):
        student_id = request.data.get('student_id')
        course_id = request.data.get('course_id')
        fmt = str(request.data.get('format', 'pdf')).lower()
        include_ai = bool(request.data.get('include_ai_summary', False))
        org_name = request.user.organisation.name if request.user.organisation else 'ALMS'
        job_id = _uuid.uuid4().hex

        if fmt not in ('pdf', 'csv'):
            return error_response("format must be 'pdf' or 'csv'.")
        if not student_id or not course_id:
            return error_response('student_id and course_id are required.')

        from apps.reports.tasks import generate_student_report_task
        generate_student_report_task.delay(student_id, course_id, org_name, include_ai, fmt, job_id)
        return created_response(
            data={'job_id': job_id},
            message='Report generation started. Poll the job status endpoint.',
        )


class ExportCourseGradeSheetView(APIView):
    """POST /api/v1/reports/export/course/"""
    permission_classes = [IsAuthenticated, IsGuide]

    def post(self, request):
        course_id = request.data.get('course_id')
        fmt = str(request.data.get('format', 'pdf')).lower()
        org_name = request.user.organisation.name if request.user.organisation else 'ALMS'
        job_id = _uuid.uuid4().hex

        if fmt not in ('pdf', 'csv'):
            return error_response("format must be 'pdf' or 'csv'.")
        if not course_id:
            return error_response('course_id is required.')

        from apps.reports.tasks import generate_course_grade_sheet_task
        generate_course_grade_sheet_task.delay(course_id, org_name, fmt, job_id)
        return created_response(
            data={'job_id': job_id},
            message='Grade sheet generation started. Poll the job status endpoint.',
        )


class ExportJobStatusView(APIView):
    """GET /api/v1/reports/export/job/<job_id>/"""
    permission_classes = [IsAuthenticated]

    def get(self, request, job_id):
        result = cache.get(f'report_job_{job_id}')
        if result is None:
            return success_response(data={'status': 'pending'})
        return success_response(data=result)


class ExportTestResultsView(APIView):
    """
    POST /api/v1/reports/export/test/
    Returns a CSV of results for a single test.
    """
    permission_classes = [IsAuthenticated, IsGuide]

    def post(self, request):
        import csv
        import io

        test_id = request.data.get('test_id')
        fmt = str(request.data.get('format', 'csv')).lower()
        if not test_id:
            return error_response('test_id is required.')

        try:
            from apps.tests_module.models import Test
            test = Test.objects.get(id=test_id, course__course_guides__guide=request.user)
        except Exception:
            return not_found_response('Test')

        attempts = TestAttempt.objects.filter(
            test=test, status__in=['submitted', 'auto_submitted']
        ).select_related('student').order_by('-score')

        if fmt == 'csv':
            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow([
                'Student Name', 'Email', 'Score', 'Total Marks', 'Percentage', 'Status', 'Submitted At'
            ])
            for a in attempts:
                writer.writerow([
                    a.student.full_name, a.student.email,
                    float(a.score or 0), test.total_marks,
                    float(a.percentage if hasattr(a, 'percentage') else
                          round(float(a.score or 0) / (test.total_marks or 1) * 100, 1)),
                    a.status,
                    a.submitted_at.strftime('%Y-%m-%d %H:%M') if a.submitted_at else '',
                ])
            from rest_framework.response import Response as DRFResponse
            return DRFResponse(
                buf.getvalue().encode('utf-8'),
                content_type='text/csv',
                headers={'Content-Disposition': f'attachment; filename="{test.title}_results.csv"'},
            )

        return error_response('Only CSV format is supported for test results export.')


class OverrideMarkView(APIView):
    """PATCH /api/v1/reports/override/"""

    permission_classes = [IsAuthenticated, IsGuide]

    def patch(self, request):
        record_type = request.data.get('type')
        record_id = request.data.get('id')
        score = request.data.get('score')
        note = request.data.get('note', '')

        if not all([record_type, record_id, score is not None]):
            return error_response('type, id, and score are required.')

        try:
            score = Decimal(str(score))
        except Exception:
            return error_response('Invalid score value.')

        if record_type == 'assignment':
            try:
                sub = StudentSubmission.objects.select_related('assignment').get(id=record_id)
                if not sub.assignment.course.course_guides.filter(guide=request.user).exists():
                    return error_response('Access denied.', status=403)
                sub.total_score_override = score
                sub.override_note = note
                sub.save(update_fields=['total_score_override', 'override_note'])
                return success_response(data={
                    'success': True,
                    'effective_score': float(sub.effective_score),
                })
            except StudentSubmission.DoesNotExist:
                return not_found_response('Submission')

        if record_type == 'diagram':
            try:
                sub = DiagramSubmission.objects.select_related('diagram_task').get(id=record_id)
                if not sub.diagram_task.course.course_guides.filter(guide=request.user).exists():
                    return error_response('Access denied.', status=403)
                sub.score_override = score
                sub.override_note = note
                sub.save(update_fields=['score_override', 'override_note'])
                return success_response(data={'success': True, 'effective_score': float(score)})
            except DiagramSubmission.DoesNotExist:
                return not_found_response('Diagram submission')

        return error_response('Override for test scores is not supported.', status=400)
