from rest_framework.permissions import BasePermission


class IsAdmin(BasePermission):
    """Allows access only to users with role='admin'."""
    message = "Admin access required."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "admin"
            and request.user.organisation is not None
        )


class IsGuide(BasePermission):
    """Allows access only to users with role='guide'."""
    message = "Guide access required."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "guide"
        )


class IsStudent(BasePermission):
    """Allows access only to users with role='student'."""
    message = "Student access required."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "student"
        )


class IsAdminOrGuide(BasePermission):
    """Allows access to admins or guides."""
    message = "Admin or Guide access required."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in ("admin", "guide")
        )


class IsGuideOrStudent(BasePermission):
    """Allows access to guides or students."""
    message = "Guide or Student access required."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in ("guide", "student")
        )


class IsProfileComplete(BasePermission):
    """Blocks users who have not yet completed their profile setup."""
    message = "Please complete your profile setup via the invitation link sent to your email."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.is_profile_complete
        )
