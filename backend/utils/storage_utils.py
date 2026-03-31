"""
MinIO (S3-compatible) storage utilities for ALMS.
Drop-in replacement for the GCS storage_utils.
All function signatures are identical to the GCS version so all
call sites in Phase 07–15 work without any changes.
"""
import io
import logging
from datetime import timedelta
from django.conf import settings
from minio import Minio
from minio.error import S3Error

logger = logging.getLogger(__name__)

_client: Minio | None = None


def get_minio_client() -> Minio:
    """Returns a singleton MinIO client, initialised once per process."""
    global _client
    if _client is None:
        _client = Minio(
            endpoint=settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=settings.MINIO_USE_SSL,
        )
        _ensure_bucket_exists(_client)
    return _client


def _ensure_bucket_exists(client: Minio):
    """Creates the ALMS bucket if it does not already exist."""
    bucket = settings.MINIO_BUCKET_NAME
    try:
        if not client.bucket_exists(bucket):
            client.make_bucket(bucket)
            logger.info(f"MinIO bucket '{bucket}' created.")
        else:
            logger.debug(f"MinIO bucket '{bucket}' already exists.")
    except S3Error as e:
        logger.error(f"MinIO bucket check/create failed: {e}")


def upload_file_to_gcs(file_obj, destination_path: str,
                        content_type: str = "application/octet-stream") -> str:
    """
    Uploads a file-like object to MinIO.
    Returns the object path (destination_path) on success.
    """
    client = get_minio_client()
    bucket = settings.MINIO_BUCKET_NAME

    if hasattr(file_obj, "read"):
        data = file_obj.read()
    else:
        data = file_obj

    length = len(data)
    client.put_object(
        bucket_name=bucket,
        object_name=destination_path,
        data=io.BytesIO(data),
        length=length,
        content_type=content_type,
    )
    logger.info(f"Uploaded to MinIO: {destination_path} ({length} bytes)")
    return destination_path


def generate_signed_url(gcs_path: str, expiration_seconds: int = 3600) -> str:
    """Generates a pre-signed URL for temporary read access to a MinIO object."""
    client = get_minio_client()
    url = client.presigned_get_object(
        bucket_name=settings.MINIO_BUCKET_NAME,
        object_name=gcs_path,
        expires=timedelta(seconds=expiration_seconds),
    )
    return url


def download_file_from_gcs(gcs_path: str) -> bytes:
    """Downloads a MinIO object and returns its raw bytes."""
    client = get_minio_client()
    response = client.get_object(
        bucket_name=settings.MINIO_BUCKET_NAME,
        object_name=gcs_path,
    )
    data = response.read()
    response.close()
    response.release_conn()
    return data


def delete_file_from_gcs(gcs_path: str):
    """Deletes a MinIO object."""
    client = get_minio_client()
    try:
        client.remove_object(
            bucket_name=settings.MINIO_BUCKET_NAME,
            object_name=gcs_path,
        )
        logger.info(f"Deleted from MinIO: {gcs_path}")
    except S3Error as e:
        logger.warning(f"MinIO delete warning for {gcs_path}: {e}")
