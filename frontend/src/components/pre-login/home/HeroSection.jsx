import React from 'react';
import { Play, ShieldCheck, Zap, Globe, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

const HeroSection = () => {
  return (
    <section className="relative min-h-screen pt-32 pb-24 flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-surface-50 via-primary-50 to-surface-100">
      {/* Background Orbs */}
      <div className="absolute top-24 -left-24 w-[500px] h-[500px] bg-primary-600 rounded-full mix-blend-multiply filter blur-[150px] opacity-10 animate-pulse"></div>
      <div className="absolute bottom-24 -right-24 w-[500px] h-[500px] bg-accent-500 rounded-full mix-blend-multiply filter blur-[150px] opacity-10 animate-pulse delay-1000"></div>

      <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center space-y-10 max-w-5xl mx-auto animate-fade-in">
          {/* Badge Pill */}
          <div className="inline-flex items-center space-x-2 px-6 py-2.5 bg-primary-600 text-white rounded-full transition-all hover:bg-primary-700 shadow-xl shadow-primary-200 group cursor-default">
            <span className="text-[11px] font-black uppercase tracking-[0.2em] leading-none">🎓 AI-Powered Academic Management</span>
          </div>

          {/* Heading */}
          <h1 className="text-6xl md:text-8xl font-black tracking-tighter leading-[0.9] text-surface-900 mix-blend-darken">
            Automate Everything.<br />
            <span className="bg-gradient-to-r from-primary-600 via-indigo-600 to-accent-500 bg-clip-text text-transparent underline decoration-primary-500/30 decoration-8 underline-offset-8 italic">
              Teach Better.
            </span>
          </h1>

          {/* Subtext */}
          <p className="text-xl md:text-2xl text-surface-600 max-w-3xl mx-auto leading-relaxed font-medium">
            The complete AI-driven platform for academic organisations — from onboarding to AI-proctored exams and real-time analytics.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center space-y-4 sm:space-y-0 sm:space-x-6 pt-6">
            <Link to="/signup" className="w-full sm:w-auto px-10 py-5 bg-primary-600 text-white text-lg font-black rounded-2xl hover:bg-primary-700 transition-all shadow-2xl shadow-primary-300 hover:-translate-y-1 flex items-center justify-center space-x-3 active:scale-95 group">
              <span>Get Started Free</span>
              <ArrowRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
            </Link>
            <button className="w-full sm:w-auto px-10 py-5 border-2 border-surface-200 bg-white/50 backdrop-blur-md text-surface-900 text-lg font-black rounded-2xl hover:bg-white hover:border-primary-500 transition-all shadow-xl hover:-translate-y-1 flex items-center justify-center space-x-3 active:scale-95 group">
              <Play className="w-5 h-5 text-primary-600 transition-transform group-hover:rotate-12" />
              <span>See How It Works</span>
            </button>
          </div>

          {/* Trust Badges */}
          <div className="flex flex-wrap items-center justify-center gap-8 pt-8 text-sm font-bold text-surface-500 grayscale transition-all hover:grayscale-0">
             <div className="flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-accent-500" />
                <span>No credit card required</span>
             </div>
             <div className="flex items-center space-x-2">
                <Zap className="w-5 h-5 text-primary-500" />
                <span>Setup in minutes</span>
             </div>
             <div className="flex items-center space-x-2">
                <Globe className="w-5 h-5 text-blue-500" />
                <span>GDPR compliant</span>
             </div>
          </div>
        </div>

        {/* Dashboard Mockup Component */}
        <div className="mt-24 px-4 animate-slide-up group relative">
          <div className="absolute inset-0 bg-gradient-to-t from-surface-50 via-transparent to-transparent z-10 h-1/2 bottom-0"></div>
          <div className="max-w-[1100px] mx-auto rounded-[3rem] p-3 bg-white/20 backdrop-blur-md border border-white shadow-[0_40px_100px_-20px_rgba(49,46,129,0.2)] relative overflow-hidden transition-all group-hover:shadow-[0_40px_100px_-20px_rgba(49,46,129,0.4)] hover:-translate-y-3">
             <div className="rounded-[2.5rem] bg-[#0f172a] h-[600px] overflow-hidden relative border border-white/5 p-8 animate-pulse-slow">
                {/* Fake Sidebar Items */}
                <div className="absolute left-0 top-0 bottom-0 w-20 border-r border-white/5 flex flex-col items-center py-10 space-y-8 bg-black/20">
                   {[...Array(6)].map((_, i) => (
                     <div key={i} className={`w-8 h-8 rounded-xl bg-white/${i === 0 ? '20' : '5'}`}></div>
                   ))}
                </div>
                {/* Fake Header */}
                <div className="h-16 border-b border-white/5 ml-20 -mt-8 flex items-center justify-end px-8 space-x-4">
                   <div className="w-48 h-8 bg-white/5 rounded-full"></div>
                   <div className="w-10 h-10 bg-primary-500/20 rounded-full border border-primary-500/30"></div>
                </div>
                {/* Fake Charts */}
                <div className="ml-20 mt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
                   <div className="h-40 bg-white/5 rounded-[2rem] p-6 border border-white/[0.02]">
                      <div className="w-12 h-12 bg-primary-600/20 rounded-2xl mb-4"></div>
                      <div className="w-3/4 h-4 bg-white/10 rounded-full"></div>
                   </div>
                   <div className="h-40 col-span-2 bg-gradient-to-br from-primary-600/10 to-indigo-600/10 rounded-[2rem] p-8 border border-primary-500/10 overflow-hidden relative">
                      <div className="absolute bottom-[-20%] left-0 right-0 h-1/2 bg-primary-600/10 rounded-full blur-3xl"></div>
                   </div>
                   <div className="h-80 col-span-3 bg-white/5 rounded-[2rem] p-10 border border-white/[0.02] grid grid-cols-6 gap-4 items-end">
                      {[1,3,2,6,4,3].map((h, i) => (
                         <div key={i} style={{ height: `${h * 15}%` }} className="bg-gradient-to-t from-primary-600 to-indigo-400 rounded-2xl opacity-60"></div>
                      ))}
                   </div>
                </div>
             </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
