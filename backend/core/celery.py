import os
import sys

# --- macOS + Celery prefork + PyTorch/sentence-transformers ---
# Without this, worker children often die with SIGABRT (OpenMP/fork interaction).
for _k, _v in (
    ("OMP_NUM_THREADS", "1"),
    ("MKL_NUM_THREADS", "1"),
    ("OPENBLAS_NUM_THREADS", "1"),
    ("NUMEXPR_NUM_THREADS", "1"),
    ("TOKENIZERS_PARALLELISM", "false"),
    ("KMP_DUPLICATE_LIB_OK", "TRUE"),
):
    os.environ.setdefault(_k, _v)
if sys.platform == "darwin":
    os.environ.setdefault("OBJC_DISABLE_INITIALIZE_FORK_SAFETY", "YES")

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")

from celery import Celery

app = Celery("alms")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
# worker_pool comes from settings CELERY_WORKER_POOL (solo on macOS by default).


@app.task(bind=True, ignore_result=True)
def debug_task(self):
    print(f"Request: {self.request!r}")
