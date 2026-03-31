from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import Course, CourseGuide, CourseStudent

User = get_user_model()


class MemberMinimalSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'email', 'full_name', 'profile_photo_url']


class CourseListSerializer(serializers.ModelSerializer):
    guide_count = serializers.IntegerField(read_only=True)
    student_count = serializers.IntegerField(read_only=True)
    guides = MemberMinimalSerializer(many=True, read_only=True)
    students = MemberMinimalSerializer(many=True, read_only=True)

    class Meta:
        model = Course
        fields = [
            'id', 'name', 'description', 'is_active',
            'guide_count', 'student_count',
            'guides', 'students',
            'created_at', 'updated_at',
        ]


class CourseCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    description = serializers.CharField(required=False, allow_blank=True, default='')
    guide_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1,
        error_messages={'min_length': 'At least one guide must be assigned.'}
    )
    student_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1,
        error_messages={'min_length': 'At least one student must be enrolled.'}
    )


class CourseUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    guide_ids = serializers.ListField(child=serializers.UUIDField(), required=False)
    student_ids = serializers.ListField(child=serializers.UUIDField(), required=False)
