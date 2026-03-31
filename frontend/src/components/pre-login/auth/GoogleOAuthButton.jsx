import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import { authService } from '../../../services/authService';

const GoogleOAuthButton = ({ flow = "signup", label = "Continue with Google" }) => {
  const [isLoading, setIsLoading] = useState(false);

  const handleInitOAuth = async () => {
    setIsLoading(true);
    try {
      const response = await authService.getGoogleOAuthUrl(flow);
      const { oauth_url } = response.data.data || response.data;
      
      if (oauth_url) {
        window.location.href = oauth_url;
      } else {
        throw new Error("Could not retrieve authentication URL.");
      }
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.error || "Failed to initialize Google login.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button
      onClick={handleInitOAuth}
      disabled={isLoading}
      className="w-full flex items-center justify-center space-x-4 px-8 py-5 border-2 border-surface-100 bg-white rounded-2xl hover:bg-surface-50 hover:border-primary-500/20 shadow-xl shadow-primary-900/[0.04] transition-all hover:-translate-y-1 active:scale-95 group disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {isLoading ? (
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      ) : (
        <>
          <svg className="w-6 h-6" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94L5.84 14.1z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          <span className="text-xl font-black text-surface-900 group-hover:text-primary-600 transition-colors italic tracking-tight">
             {label}
          </span>
        </>
      )}
    </button>
  );
};

export default GoogleOAuthButton;
