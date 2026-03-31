"""Optional stricter permission for sensitive endpoints (Phase 13)."""
from rest_framework.permissions import IsAuthenticated


class SingleActiveSessionPermission(IsAuthenticated):
    """JWT blacklist + login rotation handle invalidation; extend here if needed."""

    def has_permission(self, request, view):
        return super().has_permission(request, view)
