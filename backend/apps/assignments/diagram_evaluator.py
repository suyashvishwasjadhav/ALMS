"""
AI evaluator for hand-drawn diagram images.
Uses Google Gemini Vision when configured; otherwise returns a safe fallback.
"""
import io
import json
import logging
import re

from django.conf import settings
from PIL import Image

logger = logging.getLogger(__name__)


def evaluate_diagram(
    image_bytes_list: list,
    question_text: str,
    max_marks: int,
    dimensions: dict,
    ai_model: str = 'gemini',
) -> dict:
    """
    image_bytes_list: list of raw bytes for each image page.
    dimensions: dict like {"Topic Match": 20, "Accuracy": 25, ...}
    Returns: { score, score_breakdown, covered_aspects, missing_aspects, feedback }
    """
    if ai_model != 'gemini' or not getattr(settings, 'GEMINI_API_KEY', None):
        return _text_only_evaluation(question_text, max_marks, dimensions)

    try:
        import google.generativeai as genai
    except ImportError:
        logger.error('google-generativeai not installed.')
        return _fallback_result(dimensions, max_marks)

    genai.configure(api_key=settings.GEMINI_API_KEY)
    model = genai.GenerativeModel('gemini-2.0-flash')

    dim_lines = '\n'.join(
        f'  - {dim}: {weight}% of total marks (max {round(max_marks * weight / 100, 1)} marks)'
        for dim, weight in dimensions.items()
    )

    dim_keys = list(dimensions.keys())
    breakdown_template = ', '.join(f'"{d}": <marks earned>' for d in dim_keys)

    prompt_text = f"""You are an expert academic evaluator assessing a hand-drawn diagram submitted by a student.

TASK GIVEN TO STUDENT:
{question_text}

MAXIMUM MARKS: {max_marks}

EVALUATION DIMENSIONS:
{dim_lines}

INSTRUCTIONS:
1. Carefully examine the hand-drawn diagram image(s) provided.
2. Score each dimension based on how well the diagram meets the criteria.
3. List 2-4 aspects the student got right (covered_aspects).
4. List 2-4 aspects that are missing, incorrect, or could be improved (missing_aspects).
5. Calculate total score out of {max_marks}.
6. Provide 2-3 sentence overall feedback.

Respond ONLY with a valid JSON object:
{{
  "score": <total out of {max_marks}>,
  "score_breakdown": {{
    {breakdown_template}
  }},
  "covered_aspects": ["aspect1", "aspect2", ...],
  "missing_aspects": ["aspect1", "aspect2", ...],
  "feedback": "Overall feedback here."
}}"""

    parts = []
    for img_bytes in image_bytes_list[:3]:
        try:
            img = Image.open(io.BytesIO(img_bytes)).convert('RGB')
            parts.append(img)
        except Exception as e:
            logger.error('Image processing error: %s', e)

    if not parts:
        return _fallback_result(dimensions, max_marks)

    try:
        content = [prompt_text] + parts
        response = model.generate_content(content)
        raw = re.sub(r'```json|```', '', response.text or '').strip()
        result = json.loads(raw)
        result['score'] = min(max(float(result.get('score', 0)), 0), float(max_marks))
        sb = result.get('score_breakdown') or {}
        for k in dimensions:
            if k not in sb:
                sb[k] = 0
        result['score_breakdown'] = sb
        return result
    except Exception as e:
        logger.error('Diagram evaluation error: %s', e)
        return _fallback_result(dimensions, max_marks)


def _fallback_result(dimensions, max_marks):
    return {
        'score': 0,
        'score_breakdown': {d: 0 for d in dimensions},
        'covered_aspects': [],
        'missing_aspects': ['Evaluation could not be completed. Manual review required.'],
        'feedback': 'AI evaluation failed. Please review this submission manually.',
    }


def _text_only_evaluation(question_text, max_marks, dimensions):
    return {
        'score': 0,
        'score_breakdown': {d: 0 for d in dimensions},
        'covered_aspects': [],
        'missing_aspects': [
            'Diagram evaluation requires Gemini Vision. Set GEMINI_API_KEY and ai_model to gemini.',
        ],
        'feedback': 'Vision-based evaluation unavailable for selected model or missing API key.',
    }
