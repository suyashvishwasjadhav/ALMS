# backend/utils/validators.py
import re
from rest_framework import serializers


PASSWORD_RULES = [
    (r"[A-Z]", "Password must contain at least one uppercase letter."),
    (r"[a-z]", "Password must contain at least one lowercase letter."),
    (r"[0-9]",  "Password must contain at least one digit."),
    (r'[!@#$%^&*(),.?":{}|<>]', "Password must contain at least one special character."),
]


def validate_strong_password(value: str) -> str:
    """
    DRF-compatible password validator.
    Raises serializers.ValidationError if any rule fails.
    Returns the value unchanged if all rules pass.
    """
    if len(value) < 8:
        raise serializers.ValidationError("Password must be at least 8 characters long.")
    for pattern, message in PASSWORD_RULES:
        if not re.search(pattern, value):
            raise serializers.ValidationError(message)
    return value


def validate_email_domain(value: str, allowed_domains: list = None) -> str:
    """
    Validates that an email address has a proper format and,
    optionally, belongs to an allowed domain list.
    """
    value = value.strip().lower()
    if "@" not in value or "." not in value.split("@")[-1]:
        raise serializers.ValidationError("Enter a valid email address.")
    if allowed_domains:
        domain = value.split("@")[-1]
        if domain not in allowed_domains:
            raise serializers.ValidationError(
                f"Email domain '{domain}' is not allowed."
            )
    return value
