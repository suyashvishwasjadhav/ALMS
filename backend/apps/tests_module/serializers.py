from rest_framework import serializers

from .models import Test, TestAnswer, TestAttempt, TestQuestion


class TestQuestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = TestQuestion
        fields = [
            'id', 'question_number', 'question_text', 'marks',
            'option_a', 'option_b', 'option_c', 'option_d',
        ]


class TestQuestionWithAnswerSerializer(TestQuestionSerializer):
    class Meta(TestQuestionSerializer.Meta):
        fields = TestQuestionSerializer.Meta.fields + ['correct_option', 'model_answer']


class TestListSerializer(serializers.ModelSerializer):
    question_count = serializers.SerializerMethodField()
    attempt_count = serializers.SerializerMethodField()

    class Meta:
        model = Test
        fields = [
            'id', 'title', 'test_type', 'difficulty', 'delivery_mode',
            'time_limit_minutes', 'total_marks', 'is_published',
            'source_topic', 'created_at', 'start_time', 'end_time',
            'question_count', 'attempt_count',
        ]

    def get_question_count(self, obj):
        return obj.questions.count()

    def get_attempt_count(self, obj):
        return obj.attempts.count()


class GenerateTestSerializer(serializers.Serializer):
    course_id = serializers.UUIDField()
    title = serializers.CharField(max_length=500)
    test_type = serializers.ChoiceField(choices=['mcq', 'subjective'])
    difficulty = serializers.ChoiceField(choices=['simple', 'medium', 'difficult', 'tricky'])
    # Required (no default): if the client omits this, we must not silently save as "normal".
    delivery_mode = serializers.ChoiceField(choices=['normal', 'proctor'])
    question_count = serializers.IntegerField(min_value=1, max_value=50)
    marks_per_question = serializers.IntegerField(min_value=1, max_value=20, default=1)
    time_limit_minutes = serializers.IntegerField(min_value=5, max_value=180, default=30)
    ai_model = serializers.ChoiceField(
        choices=['groq', 'stepfun', 'nemotron', 'qwen3'],
        default='groq',
    )
    source_type = serializers.ChoiceField(choices=['topic', 'document'])
    topic = serializers.CharField(max_length=500, required=False, allow_blank=True)


class SubmitTestSerializer(serializers.Serializer):
    answers = serializers.ListField(child=serializers.DictField())


class AllowStudentRetakeSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()


class TestAttemptResultSerializer(serializers.ModelSerializer):
    answers = serializers.SerializerMethodField()
    test_title = serializers.CharField(source='test.title', read_only=True)
    test_type = serializers.CharField(source='test.test_type', read_only=True)
    total_marks = serializers.IntegerField(source='test.total_marks', read_only=True)

    class Meta:
        model = TestAttempt
        fields = [
            'id', 'test_title', 'test_type', 'total_marks', 'attempt_number',
            'score', 'percentage', 'status', 'started_at', 'submitted_at', 'answers',
        ]

    def get_answers(self, obj):
        return [{
            'question_id': str(a.question.id),
            'question_number': a.question.question_number,
            'question_text': a.question.question_text,
            'selected_option': a.selected_option,
            'text_answer': a.text_answer,
            'is_correct': a.is_correct,
            'marks_awarded': float(a.marks_awarded) if a.marks_awarded is not None else None,
            'correct_option': a.question.correct_option if obj.test.test_type == 'mcq' else None,
        } for a in obj.answers.select_related('question').all()]
