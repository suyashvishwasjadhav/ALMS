"""
AI-powered test question generator.
Generates MCQ or Subjective questions from a topic or document text.
Returns a list of structured question dicts.
"""
import json
import logging
import re

from utils.ai_clients import call_ai

logger = logging.getLogger(__name__)

DIFFICULTY_GUIDE = {
    'simple': 'straightforward, factual, directly from the material',
    'medium': 'require understanding and some application of concepts',
    'difficult': 'require deep understanding, analysis, or multi-step reasoning',
    'tricky': 'use misleading wording or precise technical distinctions',
}


def generate_mcq_questions(topic_or_text: str, count: int, difficulty: str,
                           marks_per_q: int = 1, ai_model: str = 'groq') -> list[dict]:
    diff_desc = DIFFICULTY_GUIDE.get(difficulty, 'medium difficulty')
    prompt = f"""Generate exactly {count} multiple choice questions about the following topic/content.

Topic/Content:
{topic_or_text[:6000]}

Requirements:
- Difficulty level: {difficulty} ({diff_desc})
- Each question has exactly 4 options (A, B, C, D)
- Exactly one option is correct
- Options should be plausible
- No repeated questions

Respond ONLY with a valid JSON array, no markdown, no extra text:
[
  {{
    "question_number": 1,
    "question_text": "Question here?",
    "option_a": "Option A text",
    "option_b": "Option B text",
    "option_c": "Option C text",
    "option_d": "Option D text",
    "correct_option": "A",
    "marks": {marks_per_q}
  }}
]"""

    raw = call_ai(prompt, provider=ai_model)
    return _parse_question_list(raw)


def generate_subjective_questions(topic_or_text: str, count: int, difficulty: str,
                                  marks_per_q: int = 5, ai_model: str = 'groq') -> list[dict]:
    diff_desc = DIFFICULTY_GUIDE.get(difficulty, 'medium difficulty')
    prompt = f"""Generate exactly {count} subjective (open-ended) questions about the following topic/content.

Topic/Content:
{topic_or_text[:6000]}

Requirements:
- Difficulty level: {difficulty} ({diff_desc})
- Each question should require a paragraph-level answer (3-8 sentences)
- Include a model answer for each question

Respond ONLY with a valid JSON array, no markdown, no extra text:
[
  {{
    "question_number": 1,
    "question_text": "Question here?",
    "model_answer": "A perfect answer would include: ...",
    "marks": {marks_per_q}
  }}
]"""

    raw = call_ai(prompt, provider=ai_model)
    return _parse_question_list(raw)


def _parse_question_list(raw: str) -> list[dict]:
    if not raw or not str(raw).strip():
        return []
    try:
        text = re.sub(r'```json|```', '', str(raw)).strip()
        questions = json.loads(text)
        if not isinstance(questions, list):
            raise ValueError('Expected a JSON array.')
        if questions:
            return questions
    except (json.JSONDecodeError, ValueError) as exc:
        logger.debug('Direct JSON parse failed: %s', exc)

    # Retry: extract first [...] block (models often wrap JSON in prose)
    try:
        text = re.sub(r'```json|```', '', str(raw)).strip()
        start = text.find('[')
        end = text.rfind(']')
        if start != -1 and end > start:
            chunk = text[start : end + 1]
            questions = json.loads(chunk)
            if isinstance(questions, list) and questions:
                return questions
    except (json.JSONDecodeError, ValueError) as exc:
        logger.error('Test generation parse error: %s | raw: %s', exc, str(raw)[:400])
    return []
