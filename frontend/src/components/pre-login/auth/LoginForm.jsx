import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Mail, Lock, Eye, EyeOff, Loader2, ArrowRight } from 'lucide-react';

import { useAuthStore } from '../../../store/authStore';
import { authService } from '../../../services/authService';
import { loginSchema } from '../../../utils/validationSchemas';
import GoogleOAuthButton from './GoogleOAuthButton';
import ForgotPasswordModal from './ForgotPasswordModal';

const LoginForm = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const setAuth = useAuthStore((s) => s.setAuth);

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(loginSchema)
  });

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const response = await authService.login(data.email, data.password);
      const { tokens, user } = response.data.data || response.data;
      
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
    } catch (error) {
      // Error toast handled by api.js
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-12 animate-fade-in">
        <ForgotPasswordModal open={forgotOpen} onClose={() => setForgotOpen(false)} />
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
           {/* Email */}
           <div className="space-y-3">
              <label className="text-xs font-black text-surface-400 uppercase tracking-[0.2em] ml-2">Verified Identity (Gmail)</label>
              <div className="relative">
                <Mail className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-surface-400" />
                <input
                  type="email"
                  placeholder="Enter your email address"
                  {...register('email')}
                  className="w-full bg-surface-50 border border-surface-100 rounded-3xl pl-16 pr-8 py-5 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-surface-900 placeholder:text-surface-300"
                />
                {errors.email && <p className="text-red-500 text-xs mt-3 ml-6 font-bold">{errors.email.message}</p>}
              </div>
           </div>

           {/* Password */}
           <div className="space-y-3">
              <div className="flex justify-between items-center px-2">
                 <label className="text-xs font-black text-surface-400 uppercase tracking-[0.2em]">Security Key</label>
                 <button
                   type="button"
                   className="text-xs font-black text-primary-600 hover:text-primary-700 transition-colors uppercase tracking-[0.05em] h-fit"
                   onClick={() => setForgotOpen(true)}
                 >
                   Forgot Password?
                 </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-surface-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your security key"
                  {...register('password')}
                  className="w-full bg-surface-50 border border-surface-100 rounded-3xl pl-16 pr-16 py-5 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-surface-900 placeholder:text-surface-300"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-6 top-1/2 -translate-y-1/2 p-1 text-surface-400 hover:text-primary-600 transition-colors rounded-lg"
                >
                  {showPassword ? <EyeOff size={22} /> : <Eye size={22} />}
                </button>
                {errors.password && <p className="text-red-500 text-xs mt-3 ml-6 font-bold">{errors.password.message}</p>}
              </div>
           </div>

           <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-primary-600 hover:bg-primary-700 text-white font-black py-6 rounded-[2rem] shadow-2xl shadow-primary-500/30 transition-all hover:-translate-y-1 active:scale-95 flex items-center justify-center space-x-3 disabled:opacity-50 group"
           >
              {isLoading ? <Loader2 className="w-8 h-8 animate-spin" /> : (
                <>
                  <span className="text-xl italic tracking-tighter">Enter Academy Workspace</span>
                  <ArrowRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
                </>
              )}
           </button>
        </form>

        <div className="relative flex items-center justify-center py-4">
           <div className="absolute inset-x-0 h-[1px] bg-surface-100"></div>
           <span className="relative bg-white px-6 text-xs font-black text-surface-200 uppercase tracking-[0.2em]">or bypass with</span>
        </div>

        <GoogleOAuthButton flow="login" label="Login with Google" />

        <div className="pt-6 text-center">
            <p className="text-surface-600 font-bold text-sm">
                Don&apos;t have an account?{' '}
                <Link
                  to="/signup"
                  className="text-primary-600 hover:text-primary-800 font-black underline underline-offset-4 decoration-2 transition-colors"
                >
                  Create your organisation
                </Link>
            </p>
        </div>
    </div>
  );
};

export default LoginForm;
