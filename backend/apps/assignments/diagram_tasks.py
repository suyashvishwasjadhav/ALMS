import logging
from decimal import Decimal

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=2, default_retry_delay=30, queue='assignments')
def process_diagram_submission_task(self, submission_id: str):
    """
    Downloads diagram images from GCS, sends to Gemini Vision,
    stores evaluation results, and updates submission status.
    """
    from django.apps import apps
    DiagramSubmission = apps.get_model('assignments', 'DiagramSubmission')
    from utils.storage_utils import download_file_from_gcs
    from apps.assignments.diagram_evaluator import evaluate_diagram

    try:
        sub = DiagramSubmission.objects.select_related('diagram_task').get(id=submission_id)
    except DiagramSubmission.DoesNotExist:
        logger.error('DiagramSubmission %s not found.', submission_id)
        return

    try:
        image_bytes_list = []
        for gcs_path in sub.gcs_paths:
            try:
                image_bytes_list.append(download_file_from_gcs(gcs_path))
            except Exception as e:
                logger.error('GCS download failed for %s: %s', gcs_path, e)

        if not image_bytes_list:
            raise ValueError('No images could be downloaded for evaluation.')

        task = sub.diagram_task
        result = evaluate_diagram(
            image_bytes_list=image_bytes_list,
            question_text=task.question_text,
            max_marks=task.max_marks,
            dimensions=task.evaluation_dimensions or {},
            ai_model=task.ai_model,
        )

        sub.total_score = Decimal(str(result['score']))
        sub.score_breakdown = result.get('score_breakdown', {})
        sub.feedback = result.get('feedback', '')
        sub.covered_aspects = result.get('covered_aspects', [])
        sub.missing_aspects = result.get('missing_aspects', [])
        sub.status = DiagramSubmission.Status.EVALUATED
        sub.save(update_fields=[
            'total_score', 'score_breakdown', 'feedback',
            'covered_aspects', 'missing_aspects', 'status',
        ])
        logger.info('Diagram submission %s evaluated. Score=%s', submission_id, sub.total_score)

    except Exception as exc:
        logger.exception('Diagram evaluation failed for %s: %s', submission_id, exc)
        try:
            sub = DiagramSubmission.objects.get(id=submission_id)
        except DiagramSubmission.DoesNotExist:
            return
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc)
        sub.status = DiagramSubmission.Status.ERROR
        sub.save(update_fields=['status'])
