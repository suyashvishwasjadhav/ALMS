import logging
import os
import threading

from django.apps import AppConfig

logger = logging.getLogger(__name__)


class MaterialsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.materials'
    label = 'materials'

    def ready(self):
        # Optional: load SentenceTransformer at startup so the first RAG/index hit is fast.
        # Set ALMS_PRELOAD_EMBEDDING_MODEL=1 in the environment (runserver / gunicorn / Celery).
        if os.environ.get("ALMS_PRELOAD_EMBEDDING_MODEL", "").lower() not in ("1", "true", "yes"):
            return

        def _warm():
            try:
                from utils.rag_utils import get_embedding_model

                get_embedding_model()
                logger.info("ALMS_PRELOAD_EMBEDDING_MODEL: embedding model loaded in background.")
            except Exception as exc:
                logger.warning("ALMS_PRELOAD_EMBEDDING_MODEL failed: %s", exc)

        threading.Thread(target=_warm, daemon=True, name="preload-embedding").start()
