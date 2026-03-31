import io
import logging
from celery import shared_task

from utils.plain_text import strip_markdown_like_to_plain

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=2, default_retry_delay=60)
def index_material_task(self, material_id: str):
    """
    Builds the FAISS index for a material and stores it in MinIO.
    Runs asynchronously after upload so the upload response is instant.
    """
    try:
        from apps.materials.models import Material
        from utils.rag_utils import build_faiss_index, serialise_index
        from utils.storage_utils import upload_file_to_gcs

        material = Material.objects.get(id=material_id)

        if not material.extracted_text.strip():
            logger.warning(f'No text to index for material {material_id}')
            # Mark indexed so UI stops spinning; RAG will show "not indexed" without faiss path
            material.is_indexed = True
            material.save(update_fields=['is_indexed'])
            return

        index, chunks = build_faiss_index(material.extracted_text)
        serialised = serialise_index(index, chunks)

        faiss_path = f'faiss_indexes/{material_id}.pkl'
        upload_file_to_gcs(io.BytesIO(serialised), faiss_path, 'application/octet-stream')

        material.is_indexed = True
        material.faiss_index_gcs_path = faiss_path
        material.save(update_fields=['is_indexed', 'faiss_index_gcs_path'])
        logger.info(f'FAISS index complete for material {material_id}')

    except Exception as exc:
        logger.error(f'FAISS indexing failed for {material_id}: {exc}')
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=2)
def generate_material_summary_task(self, material_id: str):
    """Generates and caches an AI summary for a material."""
    try:
        from apps.materials.models import Material
        from utils.ai_clients import call_materials_ai
        from django.utils import timezone

        material = Material.objects.get(id=material_id)
        if not material.extracted_text.strip():
            material.ai_summary = 'No extractable text in this file — nothing to summarise.'
            material.summary_generated_at = timezone.now()
            material.save(update_fields=['ai_summary', 'summary_generated_at'])
            logger.info(f'Summary skipped (no text) for material {material_id}')
            return

        text_snippet = material.extracted_text[:8000]
        prompt = f"""Analyse this document and provide a structured summary.
Document: {material.original_filename}
Content:
{text_snippet}

Return in this exact format (plain text only — no Markdown, no ** or #):
MAIN HEADINGS:
- [headings]

KEY TOPICS:
- [5-8 key topics]

OVERVIEW:
[2-3 sentence overview]"""

        summary = strip_markdown_like_to_plain(call_materials_ai(prompt))
        material.ai_summary = summary
        material.summary_generated_at = timezone.now()
        material.save(update_fields=['ai_summary', 'summary_generated_at'])
        logger.info(f'AI summary complete for material {material_id}')

    except Exception as exc:
        logger.error(f'Summary generation failed for {material_id}: {exc}')
        raise self.retry(exc=exc)
