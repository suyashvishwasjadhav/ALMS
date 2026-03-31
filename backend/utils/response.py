from rest_framework.response import Response
from rest_framework import status as http_status


def success_response(data=None, message=None, status=http_status.HTTP_200_OK, **kwargs):
    """
    Standard success envelope:
    { "success": true, "message": "...", "data": { ... } }
    """
    body = {"success": True}
    if message:
        body["message"] = message
    if data is not None:
        body["data"] = data
    body.update(kwargs)
    return Response(body, status=status)


def created_response(data=None, message=None, **kwargs):
    return success_response(data=data, message=message,
                            status=http_status.HTTP_201_CREATED, **kwargs)


def error_response(error, status=http_status.HTTP_400_BAD_REQUEST, **kwargs):
    """
    Standard error envelope:
    { "success": false, "error": "..." }
    """
    body = {"success": False, "error": error}
    body.update(kwargs)
    return Response(body, status=status)


def not_found_response(resource="Resource"):
    return error_response(f"{resource} not found.", status=http_status.HTTP_404_NOT_FOUND)


def forbidden_response(message="You do not have permission to perform this action."):
    return error_response(message, status=http_status.HTTP_403_FORBIDDEN)
