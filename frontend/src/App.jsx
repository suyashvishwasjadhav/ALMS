import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Store & Hooks
import { useAuthStore } from './store/authStore';
import { useAuthInit } from './hooks/useAuthInit';

// Pages
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import SignUpPage from './pages/SignupPage';
import LoginPage from './pages/LoginPage';
import GoogleCallbackPage from './pages/GoogleCallbackPage';
import ProfileCompletionPage from './pages/ProfileCompletionPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import GuideDashboardPage from './pages/GuideDashboardPage';
import StudentDashboardPage from './pages/StudentDashboardPage';

const ROLE_HOME = {
  admin: '/dashboard',
  guide: '/guide-dashboard',
  student: '/student-dashboard',
};

/**
 * PublicRoute component.
 * Redirects authenticated users away from public auth pages (login, signup, etc.)
 * to their respective role-based dashbaords.
 */
function PublicRoute({ children }) {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const user = useAuthStore(s => s.user);

  if (isAuthenticated && user) {
    return <Navigate to={ROLE_HOME[user.role] || '/dashboard'} replace />;
  }
  return children;
}

/**
 * PrivateRoute component.
 * Ensures only authenticated users with correct roles can access specific dashboards.
 */

function PrivateRoute({ children, allowedRoles }) {
  const { isAuthenticated, user } = useAuthStore();

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (allowedRoles && user?.role && !allowedRoles.includes(user.role)) {
    const fallback = ROLE_HOME[user.role] || '/login';
    return <Navigate to={fallback} replace />;
  }

  return children;
}

function App() {
  const { isLoading } = useAuthInit();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50 text-surface-900">
        <div className="flex flex-col items-center space-y-4">
           <div className="relative">
              <div className="w-16 h-16 border-8 border-primary-100 rounded-full"></div>
              <div className="absolute inset-0 w-16 h-16 border-8 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
           </div>
           <p className="text-sm font-black uppercase tracking-[0.3em] italic animate-pulse">Initializing System...</p>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Marketing Routes */}
        <Route path="/" element={<PublicRoute><HomePage /></PublicRoute>} />
        <Route path="/about" element={<AboutPage />} />

        {/* Public Auth Routes */}
        <Route path="/signup" element={<PublicRoute><SignUpPage /></PublicRoute>} />
        <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
        <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
        <Route path="/complete-profile" element={<ProfileCompletionPage />} />

        {/* Protected dashboards */}
        <Route path="/dashboard" element={
          <PrivateRoute allowedRoles={['admin']}>
            <AdminDashboardPage />
          </PrivateRoute>
        } />
        <Route path="/guide-dashboard" element={
          <PrivateRoute allowedRoles={['guide']}>
            <GuideDashboardPage />
          </PrivateRoute>
        } />
        <Route path="/student-dashboard" element={
          <PrivateRoute allowedRoles={['student']}>
            <StudentDashboardPage />
          </PrivateRoute>
        } />

        {/* Catch-all — unknown paths go home (must not swallow role dashboards above) */}
        <Route path="/unauthorized" element={
          <div className="min-h-screen flex items-center justify-center">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-surface-800 mb-2">Unauthorized</h2>
              <p className="text-surface-500 mb-4">You don't have permission to access this page.</p>
              <button onClick={() => window.history.back()} className="text-primary-600 hover:underline">Go back</button>
            </div>
          </div>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
