"""Auto-scoring for test attempts."""
import json
import logging
import re
from decimal import Decimal

from utils.ai_clients import call_ai

logger = logging.getLogger(__name__)


def score_mcq_attempt(attempt) -> Decimal:
    total = Decimal('0')
    for answer in attempt.answers.select_related('question').all():
        q = answer.question
        if q.test.test_type != 'mcq':
            continue
        is_correct = (answer.selected_option or '').upper() == (q.correct_option or '').upper()
        awarded = Decimal(str(q.marks)) if is_correct else Decimal('0')
        answer.is_correct = is_correct
        answer.marks_awarded = awarded
        answer.save(update_fields=['is_correct', 'marks_awarded'])
        total += awarded
    return total


def score_subjective_attempt(attempt, ai_model: str = 'groq') -> Decimal:
    total = Decimal('0')
    for answer in attempt.answers.select_related('question').all():
        q = answer.question
        if q.test.test_type != 'subjective' or not answer.text_answer.strip():
            answer.marks_awarded = Decimal('0')
            answer.save(update_fields=['marks_awarded'])
            continue

        prompt = f"""You are grading a student's answer to a subjective question.

Question: {q.question_text}
Model Answer: {q.model_answer}
Student Answer: {answer.text_answer}
Maximum Marks: {q.marks}

Score the student's answer out of {q.marks} based on key-point coverage.
Respond ONLY with JSON: {{"score": <number>}}"""

        try:
            raw = call_ai(prompt, provider=ai_model)
            raw = re.sub(r'```json|```', '', raw).strip()
            result = json.loads(raw)
            awarded = min(max(Decimal(str(result.get('score', 0))), Decimal('0')), Decimal(str(q.marks)))
        except Exception as exc:
            logger.error('Subjective scoring error: %s', exc)
            awarded = Decimal('0')

        answer.marks_awarded = awarded
        answer.save(update_fields=['marks_awarded'])
        total += awarded
    return total
