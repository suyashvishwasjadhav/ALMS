"""
AI evaluation engine for handwritten assignment answers.
Builds a dynamic prompt from the guide's evaluation matrix and calls the selected AI model.
Returns structured score breakdown, covered points, missing points.
"""
import json
import logging
import re

logger = logging.getLogger(__name__)


def _call_ai_for_model(prompt: str, ai_model: str) -> str:
    """Route to the correct evaluation model via call_ai."""
    from utils.ai_clients import call_ai
    return call_ai(prompt, provider=ai_model)


def build_evaluation_prompt(question_text: str, student_answer: str,
                             max_marks: int, evaluation_matrix: dict) -> str:
    matrix_lines = '\n'.join(
        f'  - {param}: {weight}% of total marks'
        for param, weight in evaluation_matrix.items()
    )
    param_keys = ', '.join(f'"{p}": <number: marks earned>' for p in evaluation_matrix.keys())

    return f"""You are an academic evaluator. Evaluate the student's handwritten answer.

QUESTION:
{question_text}

STUDENT'S ANSWER (extracted via OCR):
{student_answer}

MAXIMUM MARKS: {max_marks}

EVALUATION MATRIX (how to distribute marks):
{matrix_lines}

INSTRUCTIONS:
1. Score each parameter as a percentage of its allocated weight.
2. Identify 2-5 specific points the student covered correctly.
3. Identify 2-5 specific points the student missed or got wrong.
4. Calculate the total score out of {max_marks}.
5. Provide 1-2 sentence overall feedback in plain text.

Respond ONLY with a valid JSON object in this exact format (no markdown, no extra text):
{{
  "score": <number: total score out of {max_marks}>,
  "score_breakdown": {{
    {param_keys}
  }},
  "covered_points": ["point1", "point2"],
  "missing_points": ["point1", "point2"],
  "feedback": "Overall feedback in 1-2 sentences."
}}"""


def evaluate_answer(question_text: str, student_answer: str,
                    max_marks: int, evaluation_matrix: dict,
                    ai_model: str = 'groq') -> dict:
    """
    Calls the AI with the evaluation prompt and parses the JSON response.
    Returns a dict with score, score_breakdown, covered_points, missing_points, feedback.
    Falls back to a zero-score result on parse failure.
    """
    zero_result = {
        'score': 0,
        'score_breakdown': {k: 0 for k in evaluation_matrix.keys()},
        'covered_points': [],
        'missing_points': [],
        'feedback': '',
    }

    if not student_answer.strip():
        zero_result['missing_points'] = ['No answer provided.']
        zero_result['feedback'] = 'No answer was submitted for this question.'
        return zero_result

    prompt = build_evaluation_prompt(question_text, student_answer, max_marks, evaluation_matrix)
    raw = ''

    try:
        raw = _call_ai_for_model(prompt, ai_model)
        raw = re.sub(r'```json|```', '', raw).strip()
        result = json.loads(raw)
        result['score'] = min(max(float(result.get('score', 0)), 0), max_marks)
        return result
    except (json.JSONDecodeError, KeyError, TypeError, ValueError) as exc:
        logger.error('Evaluation parse error: %s | raw: %s', exc, raw[:300])
        zero_result['missing_points'] = ['Evaluation could not be completed. Please contact your guide.']
        zero_result['feedback'] = 'AI evaluation failed. Manual review required.'
        return zero_result
