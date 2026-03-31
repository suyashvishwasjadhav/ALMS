import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, CheckCircle2, ShieldCheck, Globe, Star } from 'lucide-react';

const AuthLayout = ({ children, title, subtitle }) => {
  return (
    <div className="min-h-screen flex animate-fade-in overflow-hidden">
      {/* Left Side: Branding Panel (Desktop Only) */}
      <div className="hidden lg:flex w-1/2 bg-gradient-to-br from-primary-700 via-primary-900 to-black relative flex-col justify-between p-24 text-white">
        {/* Background Visuals */}
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary-600 rounded-full blur-[200px] opacity-20 -translate-y-1/2 translate-x-1/2"></div>
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-accent-500 rounded-full blur-[200px] opacity-10 translate-y-1/2 -translate-x-1/2"></div>

        {/* Logo */}
        <Link to="/" className="flex items-center space-x-2 group relative z-10 w-fit">
          <GraduationCap className="h-10 w-10 text-white transition-transform group-hover:scale-110" />
          <span className="text-4xl font-extrabold text-white italic tracking-tighter">
            ALMS
          </span>
        </Link>

        {/* Feature List */}
        <div className="space-y-16 relative z-10">
          <div className="space-y-4">
             <div className="flex items-center space-x-2 text-indigo-300">
                <Star className="fill-indigo-300 w-5 h-5" />
                <Star className="fill-indigo-300 w-5 h-5" />
                <Star className="fill-indigo-300 w-5 h-5" />
                <Star className="fill-indigo-300 w-5 h-5" />
                <Star className="fill-indigo-300 w-5 h-5" />
             </div>
             <p className="text-3xl font-black italic tracking-tight leading-tight">
                "The most robust academic workspace we've ever used. The AI proctoring is a total game changer."
             </p>
             <p className="text-indigo-400 font-bold uppercase tracking-widest text-sm">
                — Director, Future University
             </p>
          </div>

          <div className="space-y-8">
            <div className="flex items-start space-x-5 group cursor-default">
              <div className="p-3 bg-white/10 rounded-2xl group-hover:bg-primary-600 transition-colors">
                <ShieldCheck className="w-6 h-6 text-white" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-lg text-white">Enterprise Security</h4>
                <p className="text-indigo-200/60 text-sm leading-relaxed">GDPR-compliant data protection and AI monitoring.</p>
              </div>
            </div>
            <div className="flex items-start space-x-5 group cursor-default">
              <div className="p-3 bg-white/10 rounded-2xl group-hover:bg-accent-500 transition-colors">
                <Globe className="w-6 h-6 text-white" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-lg text-white">Global Access</h4>
                <p className="text-indigo-200/60 text-sm leading-relaxed">Conduct examinations from anywhere in the world.</p>
              </div>
            </div>
            <div className="flex items-start space-x-5 group cursor-default">
              <div className="p-3 bg-white/10 rounded-2xl group-hover:bg-blue-500 transition-colors">
                <CheckCircle2 className="w-6 h-6 text-white" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-lg text-white">100% Automated</h4>
                <p className="text-indigo-200/60 text-sm leading-relaxed">Save thousands of hours on manual grading.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Info */}
        <div className="relative z-10 flex items-center space-x-4 text-xs font-bold text-indigo-400 uppercase tracking-widest">
           <span>Version 2.5</span>
           <span className="w-1 h-1 bg-indigo-400 rounded-full"></span>
           <span>Powered by Google Cloud</span>
        </div>
      </div>

      {/* Right Side: Form Area */}
      <div className="w-full lg:w-1/2 bg-white flex items-center justify-center p-8 sm:p-24 relative overflow-y-auto min-h-screen">
          <div className="max-w-md w-full animate-slide-up h-fit">
              {/* Mobile Mobile Logo */}
              <div className="lg:hidden flex justify-center mb-12">
                  <Link to="/" className="flex items-center space-x-2 group">
                      <GraduationCap className="h-10 w-10 text-primary-600 transition-transform group-hover:scale-110" />
                      <span className="text-4xl font-extrabold text-primary-600 italic tracking-tighter">
                          ALMS
                      </span>
                  </Link>
              </div>

              <div className="mb-12 space-y-4">
                 <h2 className="text-4xl font-black text-surface-900 tracking-tight leading-none italic">
                    {title}
                 </h2>
                 <p className="text-lg text-surface-500 font-medium leading-relaxed">
                    {subtitle}
                 </p>
              </div>

              {children}
          </div>
      </div>
    </div>
  );
};

export default AuthLayout;
