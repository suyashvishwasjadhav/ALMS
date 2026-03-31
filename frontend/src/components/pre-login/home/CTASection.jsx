import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ArrowRight, Shield } from 'lucide-react';

const CTASection = () => {
  return (
    <section className="py-24 bg-white relative z-10 overflow-hidden">
      {/* Background Shapes */}
      <div className="absolute top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary-600 rounded-full blur-[180px] opacity-10"></div>
      <div className="absolute top-1/2 right-0 translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-accent-500 rounded-full blur-[180px] opacity-10"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="bg-gradient-to-br from-primary-600 to-indigo-800 rounded-[4rem] p-12 md:p-24 relative overflow-hidden shadow-[0_40px_100px_-20px_rgba(49,46,129,0.45)] group">
          
          {/* Internal Orbs */}
          <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-white opacity-[0.03] rounded-full blur-[80px] translate-x-1/3 -translate-y-1/3 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-1000"></div>
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-white opacity-[0.03] rounded-full blur-[80px] -translate-x-1/3 translate-y-1/3 group-hover:scale-110 group-hover:-rotate-12 transition-transform duration-1000"></div>

          <div className="max-w-4xl mx-auto text-center space-y-12 relative z-10">
            <div className="inline-flex items-center space-x-3 px-6 py-2.5 bg-white/10 backdrop-blur-md rounded-full border border-white/10 text-white font-bold tracking-widest text-[11px] uppercase">
               <Sparkles className="w-4 h-4 text-accent-400" />
               <span>Instant Activation</span>
            </div>

            <h2 className="text-5xl md:text-7xl font-black text-white tracking-tighter leading-[0.95] drop-shadow-2xl">
               Ready to transform your <br />
               <span className="italic bg-gradient-to-r from-accent-400 to-emerald-300 bg-clip-text text-transparent">institution?</span>
            </h2>

            <p className="text-xl md:text-2xl text-white/70 max-w-2xl mx-auto font-medium">
               Join 500+ academies digitizing their entire workflow with the most advanced AI platform.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center space-y-5 sm:space-y-0 sm:space-x-8 pt-6">
              <Link to="/signup" className="w-full sm:w-auto px-12 py-6 bg-white text-primary-600 text-xl font-black rounded-2xl hover:bg-surface-50 transition-all shadow-[0_20px_50px_-10px_rgba(255,255,255,0.3)] hover:-translate-y-2 active:scale-95 flex items-center justify-center space-x-3 group">
                 <span>Start for Free Today</span>
                 <ArrowRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
              </Link>
              <div className="flex items-center space-x-3 text-white/50 text-sm font-bold group hover:text-white transition-all cursor-default">
                 <Shield className="w-6 h-6" />
                 <span>GDPR Certified Secure</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTASection;
