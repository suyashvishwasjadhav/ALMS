import React from 'react';
import { Shield, Brain, Globe, Zap, Heart, Sparkles } from 'lucide-react';

const AboutHero = () => {
  return (
    <section className="relative pt-40 pb-24 overflow-hidden bg-white">
      {/* Background Decorative Elements */}
      <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary-50 rounded-full blur-[150px] translate-x-1/3 -translate-y-1/2"></div>
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-accent-50 rounded-full blur-[150px] -translate-x-1/2 translate-y-1/2"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
          {/* Left: Content */}
          <div className="space-y-10 animate-slide-up">
            <div className="inline-flex items-center space-x-3 px-5 py-2 bg-primary-100/50 backdrop-blur-md rounded-full border border-primary-200 text-primary-700 text-xs font-black uppercase tracking-widest leading-none">
               <Sparkles className="w-3 h-3 animate-pulse" />
               <span>Our Vision</span>
            </div>

            <h1 className="text-6xl md:text-8xl font-black tracking-tighter leading-[0.9] text-surface-900 italic underline decoration-primary-500/20 decoration-8 underline-offset-8">
               Built for institutions. <br />
               <span className="bg-gradient-to-r from-primary-600 to-accent-600 bg-clip-text text-transparent">Powered by AI.</span>
            </h1>

            <p className="text-xl md:text-2xl text-surface-600 font-medium leading-relaxed max-w-xl">
               ALMS was born from a simple observation: academia is drowning in manual overhead. We created a platform that lets teachers teach and students learn, while AI handles the rest.
            </p>

            <div className="flex items-center space-x-8 pt-4">
               <div className="flex flex-col">
                  <span className="text-4xl font-black text-primary-600 tracking-tighter">500+</span>
                  <span className="text-surface-500 text-xs font-bold uppercase tracking-widest leading-relaxed">Academies Joined</span>
               </div>
               <div className="w-0.5 h-12 bg-surface-200"></div>
               <div className="flex flex-col">
                  <span className="text-4xl font-black text-accent-500 tracking-tighter">10M+</span>
                  <span className="text-surface-500 text-xs font-bold uppercase tracking-widest leading-relaxed">Evaluations Done</span>
               </div>
            </div>
          </div>

          {/* Right: Icon Cluster & Decorative Blobs */}
          <div className="relative h-[500px] lg:block animate-fade-in group">
             {/* Center Animated Blob */}
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-gradient-to-br from-primary-600 to-indigo-800 rounded-[3rem] rotate-12 blur-3xl opacity-20 animate-blob"></div>
             
             {/* Icon Cluster Layout */}
             <div className="relative h-full flex items-center justify-center">
                {/* Center Icon */}
                <div className="w-32 h-32 bg-white rounded-[2.5rem] border border-surface-100 shadow-2xl flex items-center justify-center p-8 z-20 hover:scale-110 transition-transform cursor-pointer group-hover:rotate-6">
                   <Brain className="w-full h-full text-primary-600" />
                </div>

                {/* Satellite Icons */}
                <div className="absolute top-10 left-10 w-20 h-20 bg-white rounded-3xl border border-surface-100 shadow-xl flex items-center justify-center p-5 z-10 animate-bounce transition-all decoration-primary-500/20 group-hover:top-[-20px] duration-1000">
                   <Shield className="w-full h-full text-accent-500" />
                </div>
                <div className="absolute bottom-10 right-10 w-20 h-20 bg-white rounded-3xl border border-surface-100 shadow-xl flex items-center justify-center p-5 z-10 animate-bounce delay-200 group-hover:bottom-[-20px] duration-1000">
                   <Zap className="w-full h-full text-orange-500" />
                </div>
                <div className="absolute bottom-40 left-0 w-20 h-20 bg-white rounded-3xl border border-surface-100 shadow-xl flex items-center justify-center p-5 z-10 animate-bounce delay-500 group-hover:left-[-40px] duration-1000">
                   <Globe className="w-full h-full text-blue-500" />
                </div>
                <div className="absolute top-40 right-0 w-20 h-20 bg-white rounded-3xl border border-surface-100 shadow-xl flex items-center justify-center p-5 z-10 animate-bounce delay-700 group-hover:right-[-40px] duration-1000">
                   <Heart className="w-full h-full text-red-500" />
                </div>
             </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutHero;
