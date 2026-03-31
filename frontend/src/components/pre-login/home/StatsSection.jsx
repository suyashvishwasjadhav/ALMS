import React, { useState, useEffect, useRef } from 'react';

const STATS = [
  { value: 3, units: "", label: "User Roles" },
  { value: 10, units: "+", label: "AI Models Integrated" },
  { value: 100, units: "%", label: "Automated Grading" },
  { value: 99.9, units: "%", label: "Real-Time Proctoring" },
];

const StatCard = ({ value, units, label }) => {
  const [count, setCount] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const domRef = useRef();

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        observer.unobserve(domRef.current);
      }
    });

    observer.observe(domRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    
    let start = 0;
    const end = value;
    const duration = 2000;
    const increment = end / (duration / 16); // ~60fps

    const timer = setInterval(() => {
      start += increment;
      if (start >= end) {
        setCount(end);
        clearInterval(timer);
      } else {
        setCount(parseFloat(start.toFixed(1)));
      }
    }, 16);

    return () => clearInterval(timer);
  }, [isVisible, value]);

  return (
    <div ref={domRef} className="text-center group p-8 rounded-2xl hover:bg-white/5 transition-all duration-500">
      <div className="text-6xl md:text-7xl font-black text-primary-400 mb-4 tracking-tighter group-hover:scale-110 transition-transform">
        {count}{units}
      </div>
      <div className="text-lg md:text-xl font-bold text-surface-400 uppercase tracking-[0.2em] group-hover:text-white transition-colors leading-tight">
        {label}
      </div>
    </div>
  );
};

const StatsSection = () => {
  return (
    <section className="py-32 bg-surface-900 text-white relative overflow-hidden">
      {/* Decorative Orbs */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-primary-600/10 rounded-full blur-[100px] -translate-x-1/2 -translate-y-1/2"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-[100px] translate-x-1/2 translate-y-1/2"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
          {STATS.map((stat, index) => (
            <StatCard key={index} {...stat} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default StatsSection;
