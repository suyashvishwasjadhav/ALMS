import api from './api';

export const authService = {
  /**
   * Step 1 of sign-up: get Google OAuth URL.
   * @param {"signup"|"login"} flow
   */
  getGoogleOAuthUrl: (flow = 'signup') =>
    api.get(`/auth/google/init/?flow=${flow}`),

  /**
   * Step 1 callback: exchange code/state for google_token + profile info.
   */
  handleGoogleCallback: (code, state) =>
    api.get(`/auth/google/callback/?code=${code}&state=${state}`),

  /**
   * Step 2 of sign-up: register admin organisation + user.
   */
  registerAdmin: (payload) =>
    api.post('/auth/register/admin/', payload),

  /**
   * Email + password login for all roles (implemented on backend in Phase 2).
   */
  login: (email, password) =>
    api.post('/auth/login/', { email, password }),

  /**
   * Logout (invalidates session).
   */
  logout: () =>
    api.post('/auth/logout/'),

  /**
   * Refresh the access token manually (often used by interceptors).
   */
  refreshToken: (refreshTokenValue) =>
    api.post('/auth/token/refresh/', { refresh: refreshTokenValue }),

  /**
   * Complete profile for guide/student using invite token from email.
   * GET fetches the name; POST sets password.
   */
  getInviteDetails: (inviteToken) =>
    api.get(`/auth/complete-profile/?token=${inviteToken}`),

  completeProfile: (inviteToken, password, confirmPassword) =>
    api.post('/auth/complete-profile/', {
      invite_token: inviteToken,
      password,
      confirm_password: confirmPassword,
    }),

  /**
   * Fetch current authenticated user's profile info.
   */
  getMe: () =>
    api.get('/auth/me/'),

  /** Phase 13 — forgot password */
  requestPasswordReset: (email) =>
    api.post('/auth/forgot-password/request/', { email }),

  verifyOTP: (email, otp) =>
    api.post('/auth/forgot-password/verify/', { email, otp }),

  resetPassword: (resetToken, newPassword, confirmPassword) =>
    api.post('/auth/forgot-password/reset/', {
      reset_token: resetToken,
      new_password: newPassword,
      confirm_password: confirmPassword,
    }),

  getLoginHistory: (limit = 10) =>
    api.get('/auth/login-history/', { params: { limit } }),

  /** Phase 15 — profile update */
  updateProfile: (formData) =>
    api.patch('/auth/profile/update/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  updateProfileJson: (data) =>
    api.patch('/auth/profile/update/', data),

  /** Phase 15 — notifications */
  getNotifications: () =>
    api.get('/auth/notifications/'),
};
