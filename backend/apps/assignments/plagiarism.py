"""
Two plagiarism detection rules:
1. Name Verification: First 3 words of each page must contain the student's name tokens.
2. Cross-Similarity: If two students' answers for the same question share 80-95% similarity, flag both.
"""
import logging
from difflib import SequenceMatcher

logger = logging.getLogger(__name__)


def check_name_on_pages(page_texts: list, student_full_name: str) -> bool:
    """
    Returns True (FLAGGED) if the student's name is NOT present in the
    first 3 words of ANY of their uploaded pages.
    """
    name_tokens = set(student_full_name.lower().split())
    if not name_tokens:
        return False

    for page_text in page_texts:
        words = page_text.strip().lower().split()
        first_three = set(words[:3])
        if name_tokens & first_three:
            return False

    return True


def compute_text_similarity(text_a: str, text_b: str) -> float:
    """Returns a 0.0–1.0 similarity ratio between two strings."""
    if not text_a.strip() or not text_b.strip():
        return 0.0
    return SequenceMatcher(None, text_a.lower(), text_b.lower()).ratio()


def check_cross_student_plagiarism(current_submission_id: str, question_id: str,
                                   current_text: str,
                                   threshold_low: float = 0.80,
                                   threshold_high: float = 0.95) -> list:
    """
    Compares current student's answer to all other submitted answers for the same question.
    Returns list of {'other_submission_id': str, 'similarity_score': float} where
    similarity falls in [threshold_low, threshold_high].
    Uses apps.get_model to avoid circular imports.
    """
    from django.apps import apps
    ExtractedText = apps.get_model('assignments', 'ExtractedText')

    other_texts = ExtractedText.objects.filter(
        question_id=question_id,
    ).exclude(submission_id=current_submission_id).select_related('submission')

    flagged_pairs = []
    for other in other_texts:
        sim = compute_text_similarity(current_text, other.raw_text)
        if threshold_low <= sim <= threshold_high:
            flagged_pairs.append({
                'other_submission_id': str(other.submission_id),
                'similarity_score': round(sim, 4),
            })
            logger.warning(
                'Plagiarism: submission %s ↔ %s (Q%s): %.2f%%',
                current_submission_id, other.submission_id, question_id, sim * 100,
            )

    return flagged_pairs
