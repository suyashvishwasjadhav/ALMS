import React, { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import { authService } from '../services/authService';
import { useAuthStore } from '../store/authStore';

const GoogleCallbackPage = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const hasCalled = useRef(false);
    const setGoogleTempProfile = useAuthStore((s) => s.setGoogleTempProfile);
    const setAuth = useAuthStore((s) => s.setAuth);

    useEffect(() => {
        if (hasCalled.current) return;
        hasCalled.current = true;

        const code = searchParams.get('code');
        const state = searchParams.get('state');
        const error = searchParams.get('error');

        if (error === 'access_denied') {
            toast.error("Google sign-in was cancelled.");
            navigate('/signup');
            return;
        }

        if (!code || !state) {
            toast.error("Invalid response from Google.");
            navigate('/login');
            return;
        }

        const handleOAuthCallback = async () => {
            try {
                const response = await authService.handleGoogleCallback(code, state);
                const data = response.data.data || response.data;
                const { flow, google_token, email, full_name, profile_photo_url, tokens, user } = data;

                if (flow === 'signup') {
                    // Registration Flow: store profile and move to step 2
                    setGoogleTempProfile({
                        google_token,
                        email,
                        full_name,
                        profile_photo_url
                    });
                    toast.success("Google connected successfully.");
                    navigate('/signup?step=2');
                } else if (flow === 'login') {
                    if (tokens && user) {
                        setAuth({
                            user,
                            accessToken: tokens.access,
                            refreshToken: tokens.refresh
                        });
                        toast.success(`Welcome back, ${user.full_name}!`);
                        const dashboardMap = {
                          admin: "/dashboard",
                          guide: "/guide-dashboard",
                          student: "/student-dashboard"
                        };
                        navigate(dashboardMap[user.role] || "/dashboard");
                    } else {
                        // No account found for this Google email
                        toast.error(`No account found for ${email || 'this Google email'}. Please create an organisation first.`);
                        navigate('/signup');
                    }
                }
            } catch (error) {
                console.error(error);
                const errorMsg = error.response?.data?.error || "Google authentication failed.";
                
                if (errorMsg.includes("No account found")) {
                  toast.error("No account found for this Google email. Please sign up first.");
                  navigate('/signup');
                } else {
                  toast.error(errorMsg);
                  navigate('/login');
                }
            }
        };

        handleOAuthCallback();
    }, [searchParams, navigate, setGoogleTempProfile, setAuth]);

    return (
        <div className="min-h-screen bg-[#0f172a] text-white flex flex-col items-center justify-center p-10">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary-600/20 rounded-full blur-[100px] animate-pulse"></div>
            <div className="relative z-10 text-center space-y-8 animate-fade-in h-[300px]">
                <div className="relative flex items-center justify-center">
                    <div className="w-24 h-24 border-4 border-primary-600/20 border-t-primary-600 rounded-full animate-spin"></div>
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-xl">
                        <svg className="w-8 h-8" viewBox="0 0 24 24">
                           <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                           <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                           <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94L5.84 14.1z"/>
                           <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                        </svg>
                    </div>
                </div>
                <div className="space-y-4">
                   <h1 className="text-3xl font-black italic tracking-tighter uppercase leading-none">Connecting</h1>
                   <p className="text-surface-400 font-bold uppercase tracking-[0.2em] text-sm">Authenticating your Google identity...</p>
                </div>
            </div>
        </div>
    );
};

export default GoogleCallbackPage;
