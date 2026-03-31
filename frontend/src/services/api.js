import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

// Request interceptor — attach JWT from localStorage (Zustand persist store)
api.interceptors.request.use(
  (config) => {
    try {
      const authData = JSON.parse(localStorage.getItem('alms_auth') || '{}');
      const token = authData?.state?.accessToken;
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (e) {
      console.error("Failed to parse auth data from localStorage", e);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle tokens and generic errors
let isRefreshing = false;
let refreshSubscribers = [];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Handle 401: Token Refresh logic
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve) => {
          refreshSubscribers.push((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            resolve(api(originalRequest));
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const authData = JSON.parse(localStorage.getItem('alms_auth') || '{}');
        const refreshToken = authData?.state?.refreshToken;

        if (!refreshToken) throw new Error('Refresh token missing');

        // Note: use axios directly to avoid infinite loops
        const response = await axios.post(
          `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'}/auth/token/refresh/`,
          { refresh: refreshToken }
        );

        const newAccessToken = response.data.access;

        // Manually update the persisted state (Zustand doesn't auto-sync if we mutate localStorage)
        const parsed = JSON.parse(localStorage.getItem('alms_auth') || '{}');
        if (parsed.state) {
          parsed.state.accessToken = newAccessToken;
          localStorage.setItem('alms_auth', JSON.stringify(parsed));
        }

        refreshSubscribers.forEach((callback) => callback(newAccessToken));
        refreshSubscribers = [];
        isRefreshing = false;

        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        isRefreshing = false;
        refreshSubscribers = [];
        localStorage.removeItem('alms_auth');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    // Global error handler: Toast for non-401 response errors
    if (error.response?.data?.error) {
      toast.error(error.response.data.error);
    } else if (error.code === 'ECONNABORTED') {
      toast.error("Request timed out. Please check your connection.");
    } else if (!error.response && error.request) {
      toast.error("Network error. Backend might be offline.");
    }

    return Promise.reject(error);
  }
);

export default api;
