import { useEffect, useState } from "react";
import { useAuthStore } from "../store/authStore";
import { authService } from "../services/authService";

/** Routes where we must not call GET /auth/me/ (invite & OAuth flows are unauthenticated). */
const SKIP_SESSION_VALIDATE_PREFIXES = ["/complete-profile", "/auth/google/callback"];

/**
 * On app mount, attempts to fetch current user profile to validate the stored token.
 * If the token is expired and cannot be auto-refreshed, it clears auth state.
 * Returns { isLoading } to allow the app to show a full-screen loading spinner while verifying.
 */
export function useAuthInit() {
  const [isLoading, setIsLoading] = useState(true);
  const { isAuthenticated, setAuth, clearAuth } = useAuthStore();

  useEffect(() => {
    const path =
      typeof window !== "undefined" ? window.location.pathname || "" : "";

    // Invite / OAuth pages: never hit /me/ here — avoids spurious errors if backend is
    // briefly down or the user still has a stale persisted session from another tab.
    if (SKIP_SESSION_VALIDATE_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
      setIsLoading(false);
      return;
    }

    // If not authenticated (no token), we are done.
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    // Try to fetch profile. Interceptor will handle refresh if access_token is expired.
    authService
      .getMe()
      .then((res) => {
        // Success: store updated user data.
        const user = res.data.data?.user || res.data.user;
        setAuth({
          user: user,
          accessToken: useAuthStore.getState().accessToken,
          refreshToken: useAuthStore.getState().refreshToken,
        });
      })
      .catch((error) => {
        // Error: Could not refresh token. Clear state.
        console.warn("Auth initialization failed. Logged out.", error);
        clearAuth();
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isAuthenticated, setAuth, clearAuth]);

  return { isLoading };
}
