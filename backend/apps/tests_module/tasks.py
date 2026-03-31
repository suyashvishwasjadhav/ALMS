import logging
from decimal import Decimal

from celery import shared_task

logger = logging.getLogger(__name__)


class TestGenerationStatus:
    PENDING = 'pending'
    GENERATING = 'generating'
    COMPLETE = 'complete'
    FAILED = 'failed'


@shared_task(bind=True, max_retries=2, default_retry_delay=30, queue='default')
def generate_test_task(self, task_id: str, source_text: str, test_type: str,
                       count: int, difficulty: str, marks_per_q: int,
                       ai_model: str, test_id: str):
    from django.core.cache import cache

    from apps.tests_module.generator import generate_mcq_questions, generate_subjective_questions
    from apps.tests_module.models import Test, TestQuestion

    cache_key = f'test_generation_{task_id}'
    cache.set(cache_key, {'status': TestGenerationStatus.GENERATING, 'test_id': test_id}, timeout=900)

    try:
        if test_type == 'mcq':
            questions = generate_mcq_questions(source_text, count, difficulty, marks_per_q, ai_model)
        else:
            questions = generate_subjective_questions(source_text, count, difficulty, marks_per_q, ai_model)

        if not questions:
            cache.set(
                cache_key,
                {
                    'status': TestGenerationStatus.FAILED,
                    'test_id': test_id,
                    'error': 'AI returned no parseable questions. Try another model or shorter document.',
                },
                timeout=900,
            )
            return

        test = Test.objects.get(id=test_id)
        total_marks = 0
        for idx, q_data in enumerate(questions, start=1):
            marks = int(q_data.get('marks', marks_per_q) or marks_per_q)
            TestQuestion.objects.create(
                test=test,
                question_number=q_data.get('question_number', idx),
                question_text=q_data.get('question_text', ''),
                marks=marks,
                option_a=q_data.get('option_a', ''),
                option_b=q_data.get('option_b', ''),
                option_c=q_data.get('option_c', ''),
                option_d=q_data.get('option_d', ''),
                correct_option=q_data.get('correct_option', ''),
                model_answer=q_data.get('model_answer', ''),
            )
            total_marks += marks

        test.total_marks = total_marks
        test.save(update_fields=['total_marks'])

        cache.set(
            cache_key,
            {'status': TestGenerationStatus.COMPLETE, 'test_id': test_id, 'question_count': len(questions)},
            timeout=900,
        )
    except Exception as exc:
        err_msg = str(exc)[:500]
        cache.set(
            cache_key,
            {
                'status': TestGenerationStatus.FAILED,
                'test_id': test_id,
                'error': f'Generation error: {err_msg}',
            },
            timeout=900,
        )
        logger.error('Test generation failed: %s', exc)
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=2, default_retry_delay=30, queue='default')
def score_subjective_task(self, attempt_id: str):
    from django.utils import timezone

    from apps.tests_module.models import TestAttempt
    from apps.tests_module.scorer import score_subjective_attempt

    try:
        attempt = TestAttempt.objects.select_related('test').get(id=attempt_id)
        total_score = score_subjective_attempt(attempt, ai_model='groq')
        total_marks = attempt.test.total_marks
        percentage = (total_score / total_marks * 100) if total_marks > 0 else Decimal('0')
        attempt.score = total_score
        attempt.percentage = percentage.quantize(Decimal('0.01'))
        if attempt.status == TestAttempt.AttemptStatus.IN_PROGRESS:
            attempt.status = TestAttempt.AttemptStatus.SUBMITTED
        attempt.submitted_at = attempt.submitted_at or timezone.now()
        attempt.save(update_fields=['score', 'percentage', 'status', 'submitted_at'])
    except Exception as exc:
        raise self.retry(exc=exc)
