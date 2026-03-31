from rest_framework import serializers

from .models import (Assignment, AssignmentQuestion, EvaluationResult,
                     ExtractedText, PlagiarismFlag, StudentSubmission)


class AssignmentQuestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AssignmentQuestion
        fields = ['id', 'question_number', 'question_text', 'marks']
        read_only_fields = ['id']
        extra_kwargs = {'question_number': {'required': False}}


class AssignmentCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=500)
    course_id = serializers.UUIDField()
    deadline = serializers.DateTimeField()
    ai_model = serializers.ChoiceField(
        choices=['groq', 'stepfun', 'nemotron', 'qwen3'],
        default='groq',
    )
    evaluation_matrix = serializers.DictField(
        child=serializers.IntegerField(min_value=1, max_value=100)
    )
    questions = AssignmentQuestionSerializer(many=True)

    def validate_evaluation_matrix(self, value):
        if not value:
            raise serializers.ValidationError('Evaluation matrix must have at least one parameter.')
        if len(value) > 10:
            raise serializers.ValidationError('Evaluation matrix cannot have more than 10 parameters.')
        for key, weight in value.items():
            if not isinstance(key, str) or not key.strip():
                raise serializers.ValidationError('All parameter names must be non-empty strings.')
            if not isinstance(weight, int) or weight <= 0:
                raise serializers.ValidationError(f"Weight for '{key}' must be a positive integer.")
        total = sum(value.values())
        if total != 100:
            raise serializers.ValidationError(
                f'Evaluation matrix weights must sum to 100. Current sum: {total}.'
            )
        return value

    def validate_questions(self, value):
        if not value:
            raise serializers.ValidationError('At least one question is required.')
        return value


class AssignmentListSerializer(serializers.ModelSerializer):
    questions = AssignmentQuestionSerializer(many=True, read_only=True)
    submission_count = serializers.SerializerMethodField()
    is_past_deadline = serializers.SerializerMethodField()
    course_name = serializers.CharField(source='course.name', read_only=True)

    class Meta:
        model = Assignment
        fields = [
            'id', 'title', 'course_name', 'deadline', 'total_marks', 'evaluation_matrix',
            'ai_model', 'marks_visible', 'created_at',
            'questions', 'submission_count', 'is_past_deadline',
        ]

    def get_submission_count(self, obj):
        return obj.submissions.count()

    def get_is_past_deadline(self, obj):
        from django.utils import timezone
        return timezone.now() > obj.deadline


class EvaluationResultSerializer(serializers.ModelSerializer):
    question_number = serializers.IntegerField(source='question.question_number', read_only=True)
    question_text = serializers.CharField(source='question.question_text', read_only=True)
    max_marks = serializers.IntegerField(source='question.marks', read_only=True)

    class Meta:
        model = EvaluationResult
        fields = [
            'id', 'question_number', 'question_text', 'max_marks',
            'score', 'score_breakdown', 'covered_points', 'missing_points',
            'ai_feedback', 'ai_model_used', 'evaluated_at',
        ]


class SubmissionDetailSerializer(serializers.ModelSerializer):
    evaluations = EvaluationResultSerializer(many=True, read_only=True)
    extracted_texts = serializers.SerializerMethodField()
    flags = serializers.SerializerMethodField()
    submitted_pages = serializers.SerializerMethodField()
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    student_email = serializers.CharField(source='student.email', read_only=True)
    effective_score = serializers.DecimalField(
        max_digits=6, decimal_places=2, read_only=True
    )

    class Meta:
        model = StudentSubmission
        fields = [
            'id', 'student_name', 'student_email', 'submitted_at', 'status',
            'total_score', 'total_score_override', 'override_note', 'effective_score',
            'is_plagiarised', 'evaluations', 'extracted_texts', 'submitted_pages', 'flags',
        ]

    def get_extracted_texts(self, obj):
        return [
            {
                'question_number': et.question.question_number,
                'raw_text': et.raw_text,
                'confidence': et.ocr_confidence,
            }
            for et in obj.extracted_texts.select_related('question').all()
        ]

    def get_flags(self, obj):
        return [
            {
                'type': f.flag_type,
                'question_number': f.question.question_number if f.question else None,
                'similarity_score': f.similarity_score,
                'details': f.details,
                'resolved': f.resolved,
            }
            for f in obj.flags.all()
        ]

    def get_submitted_pages(self, obj):
        from collections import defaultdict

        from utils.storage_utils import generate_signed_url

        grouped = defaultdict(list)
        pages = obj.pages.select_related('question').order_by('question__question_number', 'page_number')
        for p in pages:
            try:
                signed_url = generate_signed_url(p.gcs_path, expiration_seconds=3600)
            except Exception:
                signed_url = ''
            grouped[p.question.question_number].append({
                'page_number': p.page_number,
                'gcs_path': p.gcs_path,
                'signed_url': signed_url,
            })

        result = []
        for qn in sorted(grouped.keys()):
            result.append({
                'question_number': qn,
                'pages': grouped[qn],
            })
        return result
