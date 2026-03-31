import React from 'react';
import { Target, Eye, Gem } from 'lucide-react';

const MISSION_ITEMS = [
  {
    title: "Mission",
    description: "To eliminate the administrative burden on educators and institutions through seamless AI integration, allowing them to focus on what matters most: teaching.",
    icon: <Target className="w-10 h-10 text-primary-600" />,
    color: "bg-primary-50",
    gradient: "from-primary-600 to-indigo-600",
  },
  {
    title: "Vision",
    description: "To be the global standard for AI-powered learning management, creating a transparent and autonomous educational ecosystem accessible to every organisation.",
    icon: <Eye className="w-10 h-10 text-accent-500" />,
    color: "bg-accent-50",
    gradient: "from-accent-500 to-emerald-600",
  },
  {
    title: "Values",
    description: "We believe in integrity, automation, and academic excellence. Every line of code is written to ensure security and fair treatment for all students.",
    icon: <Gem className="w-10 h-10 text-orange-500" />,
    color: "bg-orange-50",
    gradient: "from-orange-500 to-red-500",
  },
];

const MissionSection = () => {
  return (
    <section className="py-24 bg-surface-50 border-y border-surface-200/50 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 lg:gap-20">
          {MISSION_ITEMS.map((item, index) => (
            <div key={index} className="flex flex-col space-y-8 group">
              <div className={`w-20 h-20 ${item.color} rounded-3xl flex items-center justify-center p-5 shadow-sm transform group-hover:scale-110 group-hover:rotate-3 transition-transform duration-500`}>
                {item.icon}
              </div>
              <div className="space-y-6">
                <h3 className={`text-4xl font-black bg-gradient-to-r ${item.gradient} bg-clip-text text-transparent italic tracking-tighter uppercase`}>
                   {item.title}
                </h3>
                <p className="text-lg text-surface-600 font-medium leading-[1.8]">
                   {item.description}
                </p>
              </div>
              <div className={`h-1 w-24 bg-gradient-to-r ${item.gradient} rounded-full group-hover:w-full transition-all duration-700`}></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default MissionSection;
