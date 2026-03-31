import logging
from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.courses.services import can_create_course
from utils.pagination import StandardResultsPagination
from utils.permissions import IsAdmin
from utils.response import (
    success_response, created_response, error_response, not_found_response,
)
from .models import Course, CourseGuide, CourseStudent
from .serializers import CourseListSerializer, CourseCreateSerializer, CourseUpdateSerializer

User = get_user_model()
logger = logging.getLogger(__name__)


def _get_org_guides(org, guide_ids):
    guides = User.objects.filter(id__in=guide_ids, organisation=org, role='guide', is_active=True)
    found_ids = {str(g.id) for g in guides}
    missing = [str(gid) for gid in guide_ids if str(gid) not in found_ids]
    return guides, missing


def _get_org_students(org, student_ids):
    students = User.objects.filter(id__in=student_ids, organisation=org, role='student', is_active=True)
    found_ids = {str(s.id) for s in students}
    missing = [str(sid) for sid in student_ids if str(sid) not in found_ids]
    return students, missing


class CourseListCreateView(APIView):
    """
    GET  /api/v1/courses/   → List org courses (paginated)
    POST /api/v1/courses/   → Create a new course
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        courses = Course.objects.filter(
            organisation=request.user.organisation, is_active=True
        ).prefetch_related('guides', 'students')

        search = request.query_params.get('search', '').strip()
        if search:
            courses = courses.filter(name__icontains=search)

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(courses, request)
        return success_response(
            data=paginator.get_paginated_response_data(CourseListSerializer(page, many=True).data)
        )

    def post(self, request):
        org = request.user.organisation

        allowed, reason = can_create_course(org)
        if not allowed:
            return error_response(reason, status=400)

        serializer = CourseCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        guides, missing_guides = _get_org_guides(org, data['guide_ids'])
        if missing_guides:
            return error_response(f'Guide IDs not found in your organisation: {missing_guides}')

        students, missing_students = _get_org_students(org, data['student_ids'])
        if missing_students:
            return error_response(f'Student IDs not found in your organisation: {missing_students}')

        with transaction.atomic():
            course = Course.objects.create(
                name=data['name'],
                description=data.get('description', ''),
                organisation=org,
            )
            for guide in guides:
                CourseGuide.objects.create(course=course, guide=guide, assigned_by=request.user)
            for student in students:
                CourseStudent.objects.create(course=course, student=student, enrolled_by=request.user)

        return created_response(
            data={'course': CourseListSerializer(course).data},
            message=f'Course "{course.name}" created with {guides.count()} guides and {students.count()} students.',
        )


class CourseDetailView(APIView):
    """
    GET    /api/v1/courses/<uuid>/
    PATCH  /api/v1/courses/<uuid>/
    DELETE /api/v1/courses/<uuid>/
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def _get_course(self, course_id, org):
        try:
            return Course.objects.get(id=course_id, organisation=org, is_active=True)
        except Course.DoesNotExist:
            return None

    def get(self, request, course_id):
        course = self._get_course(course_id, request.user.organisation)
        if not course:
            return not_found_response('Course')
        return success_response(data={'course': CourseListSerializer(course).data})

    def patch(self, request, course_id):
        org = request.user.organisation
        course = self._get_course(course_id, org)
        if not course:
            return not_found_response('Course')

        serializer = CourseUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            if 'name' in data:
                course.name = data['name']
            if 'description' in data:
                course.description = data['description']
            course.save()

            if 'guide_ids' in data:
                guides, missing = _get_org_guides(org, data['guide_ids'])
                if missing:
                    return error_response(f'Invalid guide IDs: {missing}')
                CourseGuide.objects.filter(course=course).delete()
                for guide in guides:
                    CourseGuide.objects.create(course=course, guide=guide, assigned_by=request.user)

            if 'student_ids' in data:
                students, missing = _get_org_students(org, data['student_ids'])
                if missing:
                    return error_response(f'Invalid student IDs: {missing}')
                CourseStudent.objects.filter(course=course).delete()
                for student in students:
                    CourseStudent.objects.create(course=course, student=student, enrolled_by=request.user)

        return success_response(data={'course': CourseListSerializer(course).data})

    def delete(self, request, course_id):
        course = self._get_course(course_id, request.user.organisation)
        if not course:
            return not_found_response('Course')
        course.is_active = False
        course.save(update_fields=['is_active'])
        # NOTE: Assignments, tests, materials, and submissions are NOT deleted.
        # They remain in the DB for data retention / audit purposes.
        # The course simply becomes invisible to all users.
        return success_response(message=f'Course "{course.name}" archived successfully.')


class GuideCourseListView(APIView):
    """GET /api/v1/courses/my-courses/ — returns courses for the logged-in guide or student."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.is_guide:
            courses = Course.objects.filter(
                course_guides__guide=user, is_active=True
            ).prefetch_related('guides', 'students')
        elif user.is_student:
            courses = Course.objects.filter(
                course_students__student=user, is_active=True
            ).prefetch_related('guides', 'students')
        else:
            return error_response('Access denied.', status=403)

        return success_response(data={
            'count': courses.count(),
            'courses': CourseListSerializer(courses, many=True).data,
        })


class OrgMembersForCourseView(APIView):
    """GET /api/v1/courses/available-members/ — guide + student lists for course creation form."""
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        org = request.user.organisation
        guides = User.objects.filter(organisation=org, role='guide', is_active=True)
        students = User.objects.filter(organisation=org, role='student', is_active=True)
        from apps.users.serializers import GuideListSerializer, StudentListSerializer
        return success_response(data={
            'guides': GuideListSerializer(guides, many=True).data,
            'students': StudentListSerializer(students, many=True).data,
        })
