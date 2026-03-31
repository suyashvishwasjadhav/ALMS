import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Lock, ShieldCheck, Loader2, ArrowRight, UserCheck } from 'lucide-react';

import AuthLayout from '../components/pre-login/auth/AuthLayout';
import { authService } from '../services/authService';
import { useAuthStore } from '../store/authStore';
import { profileCompletionSchema } from '../utils/validationSchemas';

const ProfileCompletionPage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  
  const [isLoading, setIsLoading] = useState(false);
  const [fetchingUser, setFetchingUser] = useState(true);
  const [fullName, setFullName] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(profileCompletionSchema),
    defaultValues: {
      password: '',
      confirm_password: ''
    }
  });

  const password = watch('password', '');

  // Strength score logic (consistent with Signup)
  const strengthScore = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /[0-9]/.test(password),
    /[!@#$%^&*(),.?":{}|<>]/.test(password)
  ].filter(Boolean).length;

  const getStrengthConfig = () => {
    if (strengthScore <= 1) return { color: "bg-red-500", label: "Weak" };
    if (strengthScore <= 3) return { color: "bg-orange-500", label: "Fair" };
    if (strengthScore <= 4) return { color: "bg-yellow-500", label: "Good" };
    return { color: "bg-accent-500", label: "Strong" };
  };

  const strength = getStrengthConfig();

  useEffect(() => {
    if (!token) {
      toast.error('Invalid or missing invitation link.');
      navigate('/login');
      return;
    }

    const fetchDetails = async () => {
      try {
        const response = await authService.getInviteDetails(token);
        const { full_name } = response.data.data || response.data;
        setFullName(full_name);
      } catch (error) {
        // Error toast is handled by api.js
        console.error(error);
        const errorMsg = error.response?.data?.error || "Invitation check failed.";
        
        if (errorMsg.includes("expired") || errorMsg.includes("invalid")) {
          navigate('/login');
        }
      } finally {
        setFetchingUser(false);
      }
    };

    fetchDetails();
  }, [token, navigate]);

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const response = await authService.completeProfile(
        token,
        data.password,
        data.confirm_password
      );
      
      const { tokens, user } = response.data.data || response.data;
      
      setAuth({
        user,
        accessToken: tokens.access,
        refreshToken: tokens.refresh
      });

      toast.success(`Welcome to ALMS, ${user.full_name}! Your account is now active.`);
      
      const dashboardMap = {
        admin: "/dashboard",
        guide: "/guide-dashboard",
        student: "/student-dashboard"
      };
      navigate(dashboardMap[user.role] || "/dashboard");
    } catch (error) {
       // Error toast handled by api.js
    } finally {
      setIsLoading(false);
    }
  };

  if (fetchingUser) {
    return (
      <div className="min-h-screen bg-surface-50 flex flex-col items-center justify-center p-10">
          <Loader2 className="w-16 h-16 animate-spin text-primary-600 mb-6" />
          <p className="text-surface-500 font-black uppercase tracking-[0.2em] text-sm italic">Verifying Invitation Token...</p>
      </div>
    );
  }

  return (
    <AuthLayout 
       title="Secure your workspace."
       subtitle="Set a strong master password to activate your profile and gain entry."
    >
        <div className="space-y-12">
            {/* Identity Card */}
            <div className="p-8 bg-surface-50 border border-surface-200 rounded-[2.5rem] flex items-center space-x-6 relative overflow-hidden group hover:border-primary-500/20 transition-colors">
                <div className="p-4 bg-primary-600/10 rounded-3xl group-hover:scale-110 transition-transform">
                   <UserCheck className="w-12 h-12 text-primary-600" />
                </div>
                <div className="space-y-1">
                   <h3 className="text-xl font-black text-surface-900 leading-tight italic">{fullName}</h3>
                   <p className="text-sm text-surface-400 font-bold uppercase tracking-[0.1em] opacity-70">Identity Verified</p>
                </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-10">
               {/* Password */}
               <div className="space-y-4">
                  <label className="text-xs font-black text-surface-400 uppercase tracking-[0.2em] ml-2">Security Credentials</label>
                  
                  <div className="space-y-6">
                    <div className="relative">
                      <Lock className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-surface-400" />
                      <input
                        type="password"
                        placeholder="Set New Security Key"
                        {...register('password')}
                        className="w-full bg-surface-50 border border-surface-100 rounded-3xl pl-16 pr-8 py-6 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-surface-900 placeholder:text-surface-300 shadow-sm"
                      />
                      {errors.password && <p className="text-red-500 text-xs mt-3 ml-6 font-bold tracking-tight">{errors.password.message}</p>}
                    </div>

                    {/* Strength Indicator */}
                    {password.length > 0 && (
                      <div className="px-2 space-y-3">
                         <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-surface-400">
                            <span>Master Strength: <span className={strength.color.replace('bg-', 'text-')}>{strength.label}</span></span>
                         </div>
                         <div className="grid grid-cols-4 gap-2 h-1.5">
                            {[1, 2, 3, 4].map((step) => (
                              <div 
                                 key={step} 
                                 className={`rounded-full transition-all duration-500 ${step <= strengthScore - 1 ? strength.color : 'bg-surface-200'}`}
                              ></div>
                            ))}
                         </div>
                      </div>
                    )}

                    <div className="relative">
                      <ShieldCheck className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-surface-400" />
                      <input
                        type="password"
                        placeholder="Confirm Security Key"
                        {...register('confirm_password')}
                        className="w-full bg-surface-50 border border-surface-100 rounded-3xl pl-16 pr-8 py-6 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-surface-900 placeholder:text-surface-300 shadow-sm"
                      />
                      {errors.confirm_password && <p className="text-red-500 text-xs mt-3 ml-6 font-bold tracking-tight">{errors.confirm_password.message}</p>}
                    </div>
                  </div>
               </div>

               <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-surface-900 hover:bg-black text-white font-black py-7 rounded-[2rem] shadow-2xl shadow-black/30 transition-all hover:-translate-y-2 active:scale-95 flex items-center justify-center space-x-4 disabled:opacity-50 group"
               >
                  {isLoading ? <Loader2 className="w-8 h-8 animate-spin" /> : (
                    <>
                      <span className="text-2xl italic tracking-tighter">Enter Academy</span>
                      <ArrowRight className="w-7 h-7 transition-transform group-hover:translate-x-2" />
                    </>
                  )}
               </button>
            </form>
        </div>
    </AuthLayout>
  );
};

export default ProfileCompletionPage;
