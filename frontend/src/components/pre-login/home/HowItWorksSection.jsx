import React from 'react';
import { UserPlus, Send, GraduationCap, ChevronRight } from 'lucide-react';

const STEPS = [
  {
    title: "Admin creates organisation",
    description: "Connect your Google account and establish your institution's identity in less than 2 minutes.",
    icon: <UserPlus className="w-10 h-10 text-primary-600" />,
    number: "01",
  },
  {
    title: "Invite Guides & Students",
    description: "Guides and Students receive secure links to activate their profile and set their credentials.",
    icon: <Send className="w-10 h-10 text-accent-500" />,
    number: "02",
  },
  {
    title: "Start Teaching with AI",
    description: "Create courses, upload material, and conduct automated tests on a unified platform.",
    icon: <GraduationCap className="w-10 h-10 text-primary-600" />,
    number: "03",
  },
];

const HowItWorksSection = () => {
  return (
    <section className="py-24 bg-surface-50 border-y border-surface-200/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-24 space-y-4">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight text-surface-900 leading-[1.1]">
            Up and running in <br />
            <span className="bg-gradient-to-r from-primary-600 to-indigo-600 bg-clip-text text-transparent italic tracking-tighter">
              three simple steps.
            </span>
          </h2>
          <p className="text-lg text-surface-600 max-w-2xl mx-auto font-medium">
            Seamlessly transition from manual management to AI automation with zero friction.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row items-center justify-between gap-12 relative animate-fade-in pt-12">
          {/* Connecting Line (Desktop) */}
          <div className="hidden lg:block absolute top-[40%] left-[20%] right-[20%] h-0.5 border-t-2 border-dashed border-primary-200 -z-10"></div>

          {STEPS.map((step, index) => (
            <div
              key={index}
              className="flex-1 w-full flex flex-col items-center bg-white border border-surface-200/50 p-12 rounded-[3.5rem] shadow-xl shadow-primary-900/[0.03] backdrop-blur-3xl relative hover:border-primary-500/30 hover:shadow-2xl transition-all duration-300 group"
            >
              {/* Step Badge */}
              <div className="absolute top-0 -translate-y-1/2 left-1/2 -translate-x-1/2 w-16 h-16 bg-white border-4 border-primary-50 rounded-full flex items-center justify-center font-black text-xl text-primary-600 shadow-xl group-hover:scale-110 transition-transform">
                 {step.number}
              </div>

              {/* Icon Container */}
              <div className="mb-8 p-6 bg-primary-50 rounded-3xl group-hover:bg-primary-100 transition-colors">
                {step.icon}
              </div>

              {/* Text */}
              <h3 className="text-2xl font-black text-center text-surface-800 mb-4 group-hover:text-primary-600 transition-colors italic tracking-tight">
                {step.title}
              </h3>
              <p className="text-surface-600 text-center font-medium leading-[1.6]">
                {step.description}
              </p>

              {/* Connector for Mobile/Tablet */}
              {index < STEPS.length - 1 && (
                  <div className="lg:hidden mt-8 text-primary-200">
                     <ChevronRight className="w-10 h-10 rotate-90 lg:rotate-0" />
                  </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HowItWorksSection;
