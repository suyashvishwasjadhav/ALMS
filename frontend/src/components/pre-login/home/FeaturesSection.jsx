import React from 'react';
import { Brain, Shield, MessageSquare, Search, Zap, BarChart2 } from 'lucide-react';

const FEATURE_LIST = [
  {
    title: "AI Assignment Evaluation",
    description: "Handwritten answers evaluated instantly by Gemini, Groq, and DeepSeek with custom rubrics.",
    icon: <Brain className="w-8 h-8 text-primary-500" />,
    color: "bg-primary-50",
  },
  {
    title: "AI Proctored Exams",
    description: "YOLOv3 + facial landmarking + audio analysis ensure exam integrity in real-time.",
    icon: <Shield className="w-8 h-8 text-accent-500" />,
    color: "bg-accent-50",
  },
  {
    title: "RAG Document Q&A",
    description: "Students ask questions directly from course materials via FAISS-powered retrieval.",
    icon: <MessageSquare className="w-8 h-8 text-blue-500" />,
    color: "bg-blue-50",
  },
  {
    title: "Plagiarism Detection",
    description: "Automatic cross-student answer comparison with 80–95% similarity flagging.",
    icon: <Search className="w-8 h-8 text-red-500" />,
    color: "bg-red-50",
  },
  {
    title: "Real-Time Messaging",
    description: "Socket.IO-powered threaded conversations between admins, guides, and students.",
    icon: <Zap className="w-8 h-8 text-orange-500" />,
    color: "bg-orange-50",
  },
  {
    title: "Performance Analytics",
    description: "Per-student grade breakdowns, AI summaries, and exportable PDF/CSV reports.",
    icon: <BarChart2 className="w-8 h-8 text-purple-500" />,
    color: "bg-purple-50",
  },
];

const FeaturesSection = () => {
  return (
    <section id="features" className="py-24 bg-white relative z-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-20 space-y-4">
          <h2 className="text-4xl md:text-5xl font-black tracking-tight text-surface-900 leading-[1.1]">
            Everything you need to <br />
            <span className="bg-gradient-to-r from-primary-600 to-indigo-600 bg-clip-text text-transparent italic tracking-tighter">
              run your institution.
            </span>
          </h2>
          <p className="text-lg text-surface-600 max-w-2xl mx-auto font-medium">
            Powerful tools integrated seamlessly to digitize every aspect of the student-teacher relationship.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {FEATURE_LIST.map((feature, index) => (
            <div
              key={index}
              className="p-10 bg-white border border-surface-200 rounded-[2.5rem] hover:shadow-[0_20px_50px_-10px_rgba(49,46,129,0.1)] hover:-translate-y-2 hover:border-primary-500/20 transition-all duration-300 group cursor-default"
            >
              <div className={`w-16 h-16 ${feature.color} rounded-2xl flex items-center justify-center mb-8 shadow-sm group-hover:scale-110 group-hover:rotate-3 transition-transform transition-colors`}>
                {feature.icon}
              </div>
              <h3 className="text-xl font-black text-surface-900 mb-4 group-hover:text-primary-600 transition-colors tracking-tight">
                {feature.title}
              </h3>
              <p className="text-surface-600 leading-relaxed font-medium">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FeaturesSection;
