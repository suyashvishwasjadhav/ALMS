import React from 'react';
import { Database, Cpu, Layers, HardDrive, Smartphone, Zap, Box, Cloud } from 'lucide-react';

const TECH_STACK = [
  { name: "Django", color: "bg-emerald-500", icon: <Database />, tagline: "Backend Framework" },
  { name: "React", color: "bg-sky-500", icon: <Cpu />, tagline: "Frontend SPA" },
  { name: "PostgreSQL", color: "bg-blue-600", icon: <HardDrive />, tagline: "Relational DB" },
  { name: "Google Cloud", color: "bg-red-500", icon: <Cloud />, tagline: "Infrastructure" },
  { name: "Gemini AI", color: "bg-indigo-600", icon: <Cpu />, tagline: "LLM Pipeline" },
  { name: "FAISS", color: "bg-teal-500", icon: <Box />, tagline: "Vector Storage" },
  { name: "YOLOv3", color: "bg-orange-500", icon: <Smartphone />, tagline: "Object Detection" },
  { name: "Socket.IO", color: "bg-black", icon: <Zap />, tagline: "Real-Time Comms" },
];

const TechStackSection = () => {
  return (
    <section className="py-32 bg-white relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-24 space-y-4">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight text-surface-900 leading-[1.1]">
            Powered by the <br />
            <span className="bg-gradient-to-r from-primary-600 to-indigo-600 bg-clip-text text-transparent italic tracking-tighter">
              best in the industry.
            </span>
          </h2>
          <p className="text-lg text-surface-600 max-w-2xl mx-auto font-medium">
             Our architecture is designed for scale, speed, and uncompromising precision.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {TECH_STACK.map((tech, index) => (
            <div key={index} className="flex flex-col items-center justify-center p-12 bg-white border border-surface-100 rounded-[3rem] hover:shadow-2xl hover:border-primary-500/10 hover:-translate-y-2 transition-all transition-colors duration-500 group">
              <div className={`${tech.color} w-20 h-20 rounded-3xl flex items-center justify-center text-white mb-8 group-hover:scale-110 group-hover:rotate-6 transition-transform shadow-lg shadow-black/10`}>
                {React.cloneElement(tech.icon, { size: 32 })}
              </div>
              <h4 className="text-xl font-black text-surface-900 mb-2 group-hover:text-primary-600 transition-colors tracking-tight italic">
                 {tech.name}
              </h4>
              <p className="text-[10px] font-black uppercase text-surface-400 tracking-[0.2em] whitespace-nowrap">
                 {tech.tagline}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TechStackSection;
