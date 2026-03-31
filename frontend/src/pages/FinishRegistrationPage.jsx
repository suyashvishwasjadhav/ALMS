import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'react-hot-toast';
import { ShieldCheck, Lock, Globe, Loader2, Building, ArrowRight } from 'lucide-react';
import api from '../services/api';
import useAuthStore from '../store/authStore';

const registrationSchema = z.object({
  organisation_name: z.string().min(2, 'Organisation name required'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain one uppercase letter')
    .regex(/[a-z]/, 'Must contain one lowercase letter')
    .regex(/[0-9]/, 'Must contain one digit')
    .regex(/[!@#$%^&*(),.?":{}|<>]/, 'Must contain one special character'),
  confirm_password: z.string()
}).refine((data) => data.password === data.confirm_password, {
  message: "Passwords don't match",
  path: ["confirm_password"],
});

const FinishRegistrationPage = () => {
  const profile = JSON.parse(sessionStorage.getItem('temp_google_profile') || '{}');
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(registrationSchema),
  });

  const onSubmit = async (data) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/register/admin/', {
        ...data,
        google_token: profile.google_token,
      });
      const { tokens, user } = response.data.data;
      setAuth(user, tokens.access, tokens.refresh);
      sessionStorage.removeItem('temp_google_profile');
      toast.success('Academy Registration Successful!');
      navigate('/dashboard');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!profile.google_token) {
    navigate('/signup');
    return null;
  }

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-[#0f172a] text-white overflow-hidden p-8 md:p-12 gap-12 items-center">
      <div className="hidden md:flex flex-col space-y-12">
        <div className="space-y-4">
          <div className="inline-flex items-center px-4 py-2 bg-purple-500/10 rounded-full border border-purple-500/20 text-purple-400 text-sm font-bold tracking-tight animate-bounce">
             Finalizing Activation
          </div>
          <h1 className="text-6xl font-extrabold leading-tight tracking-tighter">
            One last step to launch your <span className="bg-gradient-to-r from-purple-400 to-red-400 bg-clip-text text-transparent">Digital Academy.</span>
          </h1>
          <p className="text-xl text-gray-500 max-w-md">
            You're activating your administrative privileges for ALMS.
          </p>
        </div>

        <div className="space-y-8">
           <div className="flex items-center space-x-6 p-6 bg-white/5 backdrop-blur-xl rounded-[2rem] border border-white/5 hover:border-white/10 transition-colors group">
              <img src={profile.profile_photo_url} alt="You" className="w-16 h-16 rounded-2xl grayscale group-hover:grayscale-0 transition-all shadow-xl shadow-purple-500/20" />
              <div>
                 <p className="text-sm text-gray-500 uppercase tracking-widest font-bold">Identified As</p>
                 <h4 className="text-xl font-bold text-gray-300">{profile.full_name}</h4>
                 <p className="text-sm text-gray-600">{profile.email}</p>
              </div>
           </div>
        </div>
      </div>

      <div className="bg-white/5 backdrop-blur-3xl border border-white/10 rounded-[3rem] p-10 md:p-14 shadow-2xl relative overflow-hidden flex flex-col justify-center min-h-[700px]">
         <div className="absolute top-0 right-0 w-64 h-64 bg-red-600 rounded-full mix-blend-multiply filter blur-[100px] opacity-10"></div>
         <div className="absolute bottom-0 left-0 w-64 h-64 bg-purple-600 rounded-full mix-blend-multiply filter blur-[100px] opacity-10"></div>

         <div className="relative">
            <div className="mb-10 text-center md:text-left">
               <h3 className="text-3xl font-bold mb-2 tracking-tight">Configure Your Academy</h3>
               <p className="text-gray-500">Provide the name of your organisation and a master password.</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
               <div className="space-y-3">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Organisation Name</label>
                  <div className="relative">
                    <Building className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                    <input
                      {...register('organisation_name')}
                      placeholder="Future University"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition-all placeholder:text-gray-700"
                    />
                    {errors.organisation_name && <p className="text-red-500 text-xs mt-1 ml-4">{errors.organisation_name.message}</p>}
                  </div>
               </div>

               <div className="space-y-3">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Create Master Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                    <input
                      type="password"
                      {...register('password')}
                      placeholder="••••••••"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition-all placeholder:text-gray-700"
                    />
                    {errors.password && <p className="text-red-500 text-xs mt-1 ml-4">{errors.password.message}</p>}
                  </div>
               </div>

               <div className="space-y-3">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Confirm Password</label>
                  <div className="relative">
                    <ShieldCheck className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                    <input
                      type="password"
                      {...register('confirm_password')}
                      placeholder="••••••••"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition-all placeholder:text-gray-700"
                    />
                    {errors.confirm_password && <p className="text-red-500 text-xs mt-1 ml-4">{errors.confirm_password.message}</p>}
                  </div>
               </div>

               <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-white text-black hover:bg-gray-100 py-4 rounded-2xl font-black text-lg flex items-center justify-center space-x-2 shadow-2xl transition-all active:scale-95 disabled:opacity-50"
               >
                  {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : (
                    <>
                      <span>Complete Setup</span>
                      <ArrowRight className="w-5 h-5" />
                    </>
                  )}
               </button>
            </form>
         </div>
      </div>
    </div>
  );
};

export default FinishRegistrationPage;
