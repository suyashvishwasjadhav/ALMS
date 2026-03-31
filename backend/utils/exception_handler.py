import logging
from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import (
    AuthenticationFailed, NotAuthenticated, PermissionDenied,
    ValidationError, Throttled
)
from django.core.exceptions import ValidationError as DjangoValidationError

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    # Let DRF handle known exceptions first
    response = exception_handler(exc, context)

    if response is not None:
        # Normalise all DRF error responses into the standard envelope
        original_data = response.data

        if isinstance(exc, ValidationError):
            # Flatten nested validation errors into a readable string or dict
            error_detail = original_data
        elif isinstance(exc, Throttled):
            error_detail = (
                f"Request was throttled. "
                f"Expected available in {exc.wait:.0f} second(s)."
                if exc.wait else "Request was throttled."
            )
        elif isinstance(exc, (AuthenticationFailed, NotAuthenticated)):
            error_detail = (
                original_data.get("detail", "Authentication required.")
                if isinstance(original_data, dict) else str(original_data)
            )
        elif isinstance(exc, PermissionDenied):
            error_detail = "You do not have permission to perform this action."
        else:
            error_detail = (
                original_data.get("detail", original_data)
                if isinstance(original_data, dict) else original_data
            )

        response.data = {
            "success": False,
            "error": error_detail,
            "status_code": response.status_code,
        }
        return response

    # Handle unexpected / unhandled exceptions
    logger.exception(f"Unhandled exception in {context.get('view')}: {exc}")
    return Response(
        {
            "success": False,
            "error": "An unexpected server error occurred. Please try again.",
            "status_code": 500,
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
