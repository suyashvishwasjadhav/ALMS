from rest_framework import serializers
from .models import ProctorSession, ViolationEvent, AudioAnalysisLog


class ViolationEventSerializer(serializers.ModelSerializer):
    class Meta:
        model  = ViolationEvent
        fields = [
            "id", "violation_type", "severity", "occurred_at",
            "duration_seconds", "details", "screenshot_signed_url",
        ]


class AudioAnalysisLogSerializer(serializers.ModelSerializer):
    class Meta:
        model  = AudioAnalysisLog
        fields = ["id", "chunk_index", "transcript", "matched_keywords", "was_flagged", "analysed_at"]


class ProctorSessionListSerializer(serializers.ModelSerializer):
    student_name  = serializers.CharField(source="student.full_name", read_only=True)
    student_email = serializers.CharField(source="student.email",     read_only=True)
    student_photo = serializers.CharField(source="student.profile_photo_url", read_only=True)
    integrity_score = serializers.DecimalField(max_digits=5, decimal_places=2, read_only=True)

    class Meta:
        model  = ProctorSession
        fields = [
            "id", "student_name", "student_email", "student_photo",
            "status", "started_at", "ended_at",
            "total_violations", "critical_violations",
            "integrity_score",
        ]
