import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Building2, Lock, ShieldCheck, Loader2, ArrowRight } from 'lucide-react';

import { useAuthStore } from '../../../store/authStore';
import { authService } from '../../../services/authService';
import { adminSignUpSchema } from '../../../utils/validationSchemas';

const SignUpStep2 = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const { googleTempProfile, setAuth, clearGoogleTempProfile } = useAuthStore();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(adminSignUpSchema),
    defaultValues: {
      organisation_name: '',
      password: '',
      confirm_password: ''
    }
  });

  const password = watch('password', '');

  // Strength score logic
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

  const onSubmit = async (data) => {
    if (!googleTempProfile?.google_token) {
      toast.error("Session expired. Please restart signup.");
      navigate('/signup');
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        organisation_name: data.organisation_name,
        password: data.password,
        confirm_password: data.confirm_password,
        google_token: googleTempProfile.google_token
      };

      const response = await authService.registerAdmin(payload);
      const { tokens, user } = response.data.data || response.data;
      
      setAuth({
        user,
        accessToken: tokens.access,
        refreshToken: tokens.refresh
      });

      clearGoogleTempProfile();
      toast.success(`Academy "${data.organisation_name}" created successfully!`);
      navigate('/dashboard');
    } catch (error) {
      // Error toast is handled by api.js interceptor
    } finally {
      setIsLoading(false);
    }
  };

  if (!googleTempProfile) return null;

  return (
    <div className="space-y-10 animate-fade-in">
        {/* Profile Card */}
        <div className="p-8 bg-surface-50 border border-surface-200 rounded-[2.5rem] flex items-center space-x-6 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:rotate-12 transition-transform">
               <ShieldCheck className="w-20 h-20 text-primary-900" />
            </div>
            <div className="relative">
               {googleTempProfile.profile_photo_url ? (
                  <img 
                     src={googleTempProfile.profile_photo_url} 
                     alt="Profile" 
                     className="w-24 h-24 rounded-3xl border-4 border-white shadow-xl group-hover:scale-105 transition-transform"
                     onError={(e) => {
                        e.target.style.display = 'none';
                        e.target.nextSibling.style.display = 'flex';
                     }}
                  />
               ) : null}
               <div 
                  className="w-24 h-24 bg-primary-100 rounded-3xl border-4 border-white shadow-xl flex items-center justify-center group-hover:scale-105 transition-transform"
                  style={{ display: googleTempProfile.profile_photo_url ? 'none' : 'flex' }}
               >
                  <span className="text-3xl font-black text-primary-600 uppercase">
                     {googleTempProfile.full_name?.charAt(0) || 'U'}
                  </span>
               </div>
            </div>
            <div className="space-y-1">
               <h3 className="text-xl font-black text-surface-900 leading-tight italic">{googleTempProfile.full_name}</h3>
               <p className="text-sm text-surface-500 font-bold opacity-70 italic">{googleTempProfile.email}</p>
               <span className="inline-block px-3 py-1 bg-primary-600/10 text-primary-600 text-[10px] font-black uppercase tracking-widest rounded-full">Administrator</span>
            </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
           {/* Org Name */}
           <div className="space-y-3">
              <label className="text-xs font-black text-surface-400 uppercase tracking-[0.2em] ml-2">Organisation Identity</label>
              <div className="relative">
                <Building2 className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-surface-400 group-focus-within:text-primary-600 transition-colors" />
                <input
                  type="text"
                  placeholder="e.g. Future Academy"
                  {...register('organisation_name')}
                  className="w-full bg-surface-50 border border-surface-100 rounded-3xl pl-16 pr-8 py-5 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-surface-900 placeholder:text-surface-300"
                />
                {errors.organisation_name && <p className="text-red-500 text-xs mt-3 ml-6 font-bold">{errors.organisation_name.message}</p>}
              </div>
           </div>

           {/* Password */}
           <div className="space-y-3">
              <label className="text-xs font-black text-surface-400 uppercase tracking-[0.2em] ml-2">Security Blueprint</label>
              <div className="space-y-5">
                <div className="relative">
                  <Lock className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-surface-400" />
                  <input
                    type="password"
                    placeholder="Set Master Password"
                    {...register('password')}
                    className="w-full bg-surface-50 border border-surface-100 rounded-3xl pl-16 pr-8 py-5 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-surface-900 placeholder:text-surface-300"
                  />
                  {errors.password && <p className="text-red-500 text-xs mt-3 ml-6 font-bold">{errors.password.message}</p>}
                </div>

                {/* Strength Meter */}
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
                    placeholder="Confirm Master Password"
                    {...register('confirm_password')}
                    className="w-full bg-surface-50 border border-surface-100 rounded-3xl pl-16 pr-8 py-5 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-surface-900 placeholder:text-surface-300"
                  />
                  {errors.confirm_password && <p className="text-red-500 text-xs mt-3 ml-6 font-bold">{errors.confirm_password.message}</p>}
                </div>
              </div>
           </div>

           <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-primary-600 hover:bg-primary-700 text-white font-black py-6 rounded-[2rem] shadow-2xl shadow-primary-500/30 transition-all hover:-translate-y-1 active:scale-95 flex items-center justify-center space-x-3 disabled:opacity-50 group"
           >
              {isLoading ? <Loader2 className="w-8 h-8 animate-spin" /> : (
                <>
                  <span className="text-xl italic tracking-tighter">Initialize Academy</span>
                  <ArrowRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
                </>
              )}
           </button>
        </form>

        <div className="text-center pt-8">
          <p className="text-surface-600 font-bold text-sm">
            Already have an account?{' '}
            <Link
              to="/login"
              className="text-primary-600 hover:text-primary-800 font-black underline underline-offset-4 decoration-2 transition-colors"
            >
              Log in
            </Link>
          </p>
        </div>
    </div>
  );
};

export default SignUpStep2;
