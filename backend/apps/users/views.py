import csv
import io
import re
import secrets
import logging

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import transaction
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.authentication.tasks import send_invitation_email_task
from utils.pagination import StandardResultsPagination
from utils.permissions import IsAdmin
from utils.response import (
    success_response, created_response, error_response,
    not_found_response,
)
from utils.throttles import FileUploadThrottle
from .models import GuideProfile, StudentProfile, CustomColumn, CustomColumnValue
from .serializers import (
    GuideListSerializer, StudentListSerializer,
    AddMemberSerializer, UpdateMemberSerializer,
    CustomColumnSerializer,
)

User = get_user_model()
logger = logging.getLogger(__name__)

INVITE_TOKEN_TTL = 60 * 60 * 72  # 72 hours
CSV_MAX_SIZE = 5 * 1024 * 1024   # 5 MB
MAX_CUSTOM_COLUMNS = 10
EMAIL_REGEX = re.compile(r'^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$')


def _generate_invite_token(user):
    token = secrets.token_urlsafe(48)
    cache.set(f'invite_token_{token}', str(user.id), timeout=INVITE_TOKEN_TTL)
    return token


def _get_invite_link(token, request):
    frontend_url = 'http://localhost:5173'
    return f'{frontend_url}/complete-profile?token={token}'


def _send_invite_async(user, org_name, request):
    """Generates invite token and dispatches invite email as a Celery task."""
    token = _generate_invite_token(user)
    link = _get_invite_link(token, request)
    send_invitation_email_task.delay(
        recipient_email=user.email,
        full_name=user.full_name,
        role=user.role,
        organisation_name=org_name,
        invite_link=link,
    )
    return token


# ─── GUIDE VIEWS ─────────────────────────────────────────────────────────────

class GuideListCreateView(APIView):
    """
    GET  /api/v1/users/guides/   → List all guides (paginated)
    POST /api/v1/users/guides/   → Add a single guide + send invite
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        org = request.user.organisation
        qs = User.objects.filter(
            organisation=org, role='guide'
        ).select_related('guide_profile').prefetch_related('custom_column_values__column')

        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(full_name__icontains=search) | qs.filter(email__icontains=search)

        sort_map = {
            'name_asc': 'full_name', 'name_desc': '-full_name',
            'date_asc': 'date_joined', 'date_desc': '-date_joined',
        }
        qs = qs.order_by(sort_map.get(request.query_params.get('sort', 'date_desc'), '-date_joined'))

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = GuideListSerializer(page, many=True)
        return success_response(data=paginator.get_paginated_response_data(serializer.data))

    def post(self, request):
        serializer = AddMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        org = request.user.organisation

        existing = User.objects.filter(email=data['email']).first()
        if existing:
            # If the user was previously removed (no org, inactive) — reactivate them
            if existing.organisation is None and not existing.is_active:
                with transaction.atomic():
                    existing.organisation = org
                    existing.is_active = True
                    existing.full_name = data['full_name']
                    existing.role = User.Role.GUIDE
                    existing.is_profile_complete = False
                    existing.set_unusable_password()
                    existing.save(update_fields=[
                        'organisation', 'is_active', 'full_name',
                        'role', 'is_profile_complete', 'password',
                    ])
                    GuideProfile.objects.get_or_create(user=existing, defaults={'added_by': request.user})
                _send_invite_async(existing, org.name, request)
                return created_response(
                    data={'guide': GuideListSerializer(existing).data},
                    message=f'Guide {existing.full_name} re-added and invitation resent to {existing.email}.',
                )
            # Active or in another org — genuinely blocked
            return error_response(
                f'A user with email {data["email"]} already exists in the system.',
                status=409,
            )

        with transaction.atomic():
            user = User.objects.create_user(
                email=data['email'],
                full_name=data['full_name'],
                role=User.Role.GUIDE,
                password=None,
                organisation=org,
                is_profile_complete=False,
                is_active=True,
            )
            user.set_unusable_password()
            user.save()
            GuideProfile.objects.create(user=user, added_by=request.user)

        # Email dispatch AFTER the transaction
        _send_invite_async(user, org.name, request)

        return created_response(
            data={'guide': GuideListSerializer(user).data},
            message=f'Guide {user.full_name} added and invitation sent to {user.email}.',
        )


class GuideBulkUploadView(APIView):
    """POST /api/v1/users/guides/bulk-upload/"""
    permission_classes = [IsAuthenticated, IsAdmin]
    parser_classes = [MultiPartParser]
    throttle_classes = [FileUploadThrottle]

    def post(self, request):
        csv_file = request.FILES.get('file')
        if not csv_file:
            return error_response('No CSV file provided.')
        if not csv_file.name.endswith('.csv'):
            return error_response('File must be a .csv file.')
        if csv_file.size > CSV_MAX_SIZE:
            return error_response('CSV file must not exceed 5 MB.')

        org = request.user.organisation
        decoded = csv_file.read().decode('utf-8')
        reader = csv.DictReader(io.StringIO(decoded))

        if not {'email', 'full_name'}.issubset(set(reader.fieldnames or [])):
            return error_response('CSV must have columns: email, full_name')

        created, skipped, errors = [], [], []
        users_to_invite = []

        with transaction.atomic():
            for i, row in enumerate(reader, start=2):
                email = row.get('email', '').strip().lower()
                full_name = row.get('full_name', '').strip()

                if not email or not full_name:
                    errors.append({'row': i, 'reason': 'Missing email or full_name'})
                    continue

                if not EMAIL_REGEX.match(email):
                    errors.append({'row': i, 'reason': f'Invalid email format: {email}'})
                    continue

                if User.objects.filter(email=email).exists():
                    skipped.append({'email': email, 'reason': 'Already exists'})
                    continue

                try:
                    user = User.objects.create_user(
                        email=email, full_name=full_name,
                        role=User.Role.GUIDE, password=None,
                        organisation=org, is_profile_complete=False, is_active=True,
                    )
                    user.set_unusable_password()
                    user.save()
                    GuideProfile.objects.create(user=user, added_by=request.user)
                    created.append(email)
                    users_to_invite.append(user)
                except Exception as e:
                    errors.append({'row': i, 'email': email, 'reason': str(e)})

        # Dispatch invites outside the transaction
        for user in users_to_invite:
            _send_invite_async(user, org.name, request)

        return success_response(data={
            'summary': {'created': len(created), 'skipped': len(skipped), 'errors': len(errors)},
            'created_emails': created,
            'skipped': skipped,
            'errors': errors,
        })


class GuideDetailView(APIView):
    """GET / PATCH / DELETE /api/v1/users/guides/<uuid>/"""
    permission_classes = [IsAuthenticated, IsAdmin]

    def _get_guide(self, user_id, org):
        try:
            return User.objects.get(id=user_id, organisation=org, role='guide')
        except User.DoesNotExist:
            return None

    def get(self, request, user_id):
        guide = self._get_guide(user_id, request.user.organisation)
        if not guide:
            return not_found_response('Guide')
        return success_response(data={'guide': GuideListSerializer(guide).data})

    def patch(self, request, user_id):
        guide = self._get_guide(user_id, request.user.organisation)
        if not guide:
            return not_found_response('Guide')

        serializer = UpdateMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if 'full_name' in data:
            guide.full_name = data['full_name']
            guide.save(update_fields=['full_name'])

        if 'custom_values' in data:
            for cv in data['custom_values']:
                try:
                    col = CustomColumn.objects.get(
                        id=cv['column_id'], organisation=request.user.organisation
                    )
                    CustomColumnValue.objects.update_or_create(
                        column=col, user=guide,
                        defaults={'value': cv['value']},
                    )
                except CustomColumn.DoesNotExist:
                    pass

        return success_response(data={'guide': GuideListSerializer(guide).data})

    def delete(self, request, user_id):
        guide = self._get_guide(user_id, request.user.organisation)
        if not guide:
            return not_found_response('Guide')

        guide.organisation = None
        guide.is_active = False
        guide.save(update_fields=['organisation', 'is_active'])
        return success_response(message=f'Guide {guide.full_name} removed from the organisation.')


class ResendInviteView(APIView):
    """
    POST /api/v1/users/guides/<uuid>/resend-invite/
    POST /api/v1/users/students/<uuid>/resend-invite/
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, user_id, role):
        try:
            user = User.objects.get(
                id=user_id, organisation=request.user.organisation, role=role
            )
        except User.DoesNotExist:
            return not_found_response(role.capitalize())

        if user.is_profile_complete:
            return error_response('This user has already completed their profile.')

        _send_invite_async(user, request.user.organisation.name, request)
        return success_response(message=f'Invitation resent to {user.email}.')


# ─── STUDENT VIEWS ────────────────────────────────────────────────────────────

class StudentListCreateView(APIView):
    """
    GET  /api/v1/users/students/   → List students (paginated)
    POST /api/v1/users/students/   → Add single student + send invite
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        org = request.user.organisation
        qs = User.objects.filter(
            organisation=org, role='student'
        ).select_related('student_profile').prefetch_related('custom_column_values__column')

        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(full_name__icontains=search) | qs.filter(email__icontains=search)

        sort_map = {
            'name_asc': 'full_name', 'name_desc': '-full_name',
            'date_asc': 'date_joined', 'date_desc': '-date_joined',
        }
        qs = qs.order_by(sort_map.get(request.query_params.get('sort', 'date_desc'), '-date_joined'))

        paginator = StandardResultsPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = StudentListSerializer(page, many=True)
        return success_response(data=paginator.get_paginated_response_data(serializer.data))

    def post(self, request):
        serializer = AddMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        org = request.user.organisation

        existing = User.objects.filter(email=data['email']).first()
        if existing:
            # If the user was previously removed (no org, inactive) — reactivate them
            if existing.organisation is None and not existing.is_active:
                with transaction.atomic():
                    existing.organisation = org
                    existing.is_active = True
                    existing.full_name = data['full_name']
                    existing.role = User.Role.STUDENT
                    existing.is_profile_complete = False
                    existing.set_unusable_password()
                    existing.save(update_fields=[
                        'organisation', 'is_active', 'full_name',
                        'role', 'is_profile_complete', 'password',
                    ])
                    StudentProfile.objects.get_or_create(user=existing, defaults={'added_by': request.user})
                _send_invite_async(existing, org.name, request)
                return created_response(
                    data={'student': StudentListSerializer(existing).data},
                    message=f'Student {existing.full_name} re-added and invitation resent to {existing.email}.',
                )
            return error_response(
                f'A user with email {data["email"]} already exists.',
                status=409,
            )

        with transaction.atomic():
            user = User.objects.create_user(
                email=data['email'], full_name=data['full_name'],
                role=User.Role.STUDENT, password=None,
                organisation=org, is_profile_complete=False, is_active=True,
            )
            user.set_unusable_password()
            user.save()
            StudentProfile.objects.create(user=user, added_by=request.user)

        # Email dispatch AFTER the transaction
        _send_invite_async(user, org.name, request)

        return created_response(
            data={'student': StudentListSerializer(user).data},
            message=f'Student {user.full_name} added and invitation sent.',
        )


class StudentBulkUploadView(APIView):
    """POST /api/v1/users/students/bulk-upload/"""
    permission_classes = [IsAuthenticated, IsAdmin]
    parser_classes = [MultiPartParser]
    throttle_classes = [FileUploadThrottle]

    def post(self, request):
        csv_file = request.FILES.get('file')
        if not csv_file or not csv_file.name.endswith('.csv'):
            return error_response('Valid CSV file required.')
        if csv_file.size > CSV_MAX_SIZE:
            return error_response('CSV file must not exceed 5 MB.')

        org = request.user.organisation
        decoded = csv_file.read().decode('utf-8')
        reader = csv.DictReader(io.StringIO(decoded))

        if not {'email', 'full_name'}.issubset(set(reader.fieldnames or [])):
            return error_response('CSV must have: email, full_name')

        created, skipped, errors = [], [], []
        users_to_invite = []

        with transaction.atomic():
            for i, row in enumerate(reader, start=2):
                email = row.get('email', '').strip().lower()
                full_name = row.get('full_name', '').strip()

                if not email or not full_name:
                    errors.append({'row': i, 'reason': 'Missing fields'})
                    continue

                if not EMAIL_REGEX.match(email):
                    errors.append({'row': i, 'reason': f'Invalid email format: {email}'})
                    continue

                if User.objects.filter(email=email).exists():
                    skipped.append({'email': email, 'reason': 'Already exists'})
                    continue

                try:
                    user = User.objects.create_user(
                        email=email, full_name=full_name,
                        role=User.Role.STUDENT, password=None,
                        organisation=org, is_profile_complete=False, is_active=True,
                    )
                    user.set_unusable_password()
                    user.save()
                    StudentProfile.objects.create(user=user, added_by=request.user)
                    created.append(email)
                    users_to_invite.append(user)
                except Exception as e:
                    errors.append({'row': i, 'email': email, 'reason': str(e)})

        # Dispatch invites outside the transaction
        for user in users_to_invite:
            _send_invite_async(user, org.name, request)

        return success_response(data={
            'summary': {'created': len(created), 'skipped': len(skipped), 'errors': len(errors)},
            'created_emails': created,
            'skipped': skipped,
            'errors': errors,
        })


class StudentDetailView(APIView):
    """GET / PATCH / DELETE /api/v1/users/students/<uuid>/"""
    permission_classes = [IsAuthenticated, IsAdmin]

    def _get_student(self, user_id, org):
        try:
            return User.objects.get(id=user_id, organisation=org, role='student')
        except User.DoesNotExist:
            return None

    def get(self, request, user_id):
        s = self._get_student(user_id, request.user.organisation)
        if not s:
            return not_found_response('Student')
        return success_response(data={'student': StudentListSerializer(s).data})

    def patch(self, request, user_id):
        s = self._get_student(user_id, request.user.organisation)
        if not s:
            return not_found_response('Student')

        ser = UpdateMemberSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data

        if 'full_name' in data:
            s.full_name = data['full_name']
            s.save(update_fields=['full_name'])

        if 'custom_values' in data:
            for cv in data['custom_values']:
                try:
                    col = CustomColumn.objects.get(
                        id=cv['column_id'], organisation=request.user.organisation
                    )
                    CustomColumnValue.objects.update_or_create(
                        column=col, user=s,
                        defaults={'value': cv['value']},
                    )
                except CustomColumn.DoesNotExist:
                    pass

        return success_response(data={'student': StudentListSerializer(s).data})

    def delete(self, request, user_id):
        s = self._get_student(user_id, request.user.organisation)
        if not s:
            return not_found_response('Student')

        s.organisation = None
        s.is_active = False
        s.save(update_fields=['organisation', 'is_active'])
        return success_response(message=f'Student {s.full_name} removed.')


# ─── CUSTOM COLUMN VIEWS ──────────────────────────────────────────────────────

class CustomColumnListCreateView(APIView):
    """
    GET  /api/v1/users/custom-columns/?target_type=guide|student
    POST /api/v1/users/custom-columns/
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        target = request.query_params.get('target_type', 'guide')
        cols = CustomColumn.objects.filter(
            organisation=request.user.organisation, target_type=target
        )
        return success_response(data={'columns': CustomColumnSerializer(cols, many=True).data})

    def post(self, request):
        ser = CustomColumnSerializer(data=request.data)
        ser.is_valid(raise_exception=True)

        existing_count = CustomColumn.objects.filter(
            organisation=request.user.organisation,
            target_type=request.data.get('target_type'),
        ).count()

        if existing_count >= MAX_CUSTOM_COLUMNS:
            return error_response(
                f'Maximum of {MAX_CUSTOM_COLUMNS} custom columns per type is allowed.'
            )

        col = ser.save(organisation=request.user.organisation)
        return created_response(data={'column': CustomColumnSerializer(col).data})


class CustomColumnDetailView(APIView):
    """DELETE /api/v1/users/custom-columns/<uuid>/"""
    permission_classes = [IsAuthenticated, IsAdmin]

    def delete(self, request, col_id):
        try:
            col = CustomColumn.objects.get(id=col_id, organisation=request.user.organisation)
            col.delete()
            return success_response(message='Column deleted.')
        except CustomColumn.DoesNotExist:
            return not_found_response('Column')
