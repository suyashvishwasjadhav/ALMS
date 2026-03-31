from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import GuideProfile, StudentProfile, CustomColumn, CustomColumnValue

User = get_user_model()


class CustomColumnSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomColumn
        fields = ['id', 'name', 'target_type', 'display_order', 'created_at']
        read_only_fields = ['id', 'created_at']


class CustomColumnValueSerializer(serializers.ModelSerializer):
    column_name = serializers.CharField(source='column.name', read_only=True)
    column_id = serializers.UUIDField(source='column.id', read_only=True)

    class Meta:
        model = CustomColumnValue
        fields = ['column_id', 'column_name', 'value']


class GuideListSerializer(serializers.ModelSerializer):
    custom_values = serializers.SerializerMethodField()
    added_at = serializers.SerializerMethodField()
    is_profile_complete = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            'id', 'email', 'full_name', 'profile_photo_url',
            'is_profile_complete', 'date_joined', 'added_at', 'custom_values',
        ]

    def get_added_at(self, obj):
        if hasattr(obj, 'guide_profile'):
            return obj.guide_profile.added_at
        return obj.date_joined

    def get_custom_values(self, obj):
        values = obj.custom_column_values.select_related('column').all()
        return CustomColumnValueSerializer(values, many=True).data


class StudentListSerializer(serializers.ModelSerializer):
    custom_values = serializers.SerializerMethodField()
    added_at = serializers.SerializerMethodField()
    is_profile_complete = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            'id', 'email', 'full_name', 'profile_photo_url',
            'is_profile_complete', 'date_joined', 'added_at', 'custom_values',
        ]

    def get_added_at(self, obj):
        if hasattr(obj, 'student_profile'):
            return obj.student_profile.added_at
        return obj.date_joined

    def get_custom_values(self, obj):
        values = obj.custom_column_values.select_related('column').all()
        return CustomColumnValueSerializer(values, many=True).data


class AddMemberSerializer(serializers.Serializer):
    email = serializers.EmailField()
    full_name = serializers.CharField(max_length=255)

    def validate_email(self, value):
        return value.lower().strip()


class UpdateCustomValueSerializer(serializers.Serializer):
    column_id = serializers.UUIDField()
    value = serializers.CharField(max_length=500, allow_blank=True)


class UpdateMemberSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=255, required=False)
    custom_values = UpdateCustomValueSerializer(many=True, required=False)
