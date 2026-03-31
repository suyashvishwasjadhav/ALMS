import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Mail, Facebook, Twitter, Linkedin, Github } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="bg-surface-900 border-t border-white/5 pt-20 pb-10 text-surface-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-16">
          {/* Logo & Tagline */}
          <div className="col-span-1 md:col-span-1 space-y-6">
            <Link to="/" className="flex items-center space-x-2 group">
              <GraduationCap className="h-8 w-8 text-primary-400" />
              <span className="text-3xl font-black bg-gradient-to-r from-primary-400 to-indigo-300 bg-clip-text text-transparent italic tracking-tighter">
                ALMS
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-surface-500">
              The complete AI-driven platform for academic organisations. Automate grading, proctoring, and management in one unified workspace.
            </p>
            <div className="flex space-x-4 pt-4">
               <a href="#" className="p-2 bg-white/5 rounded-lg hover:bg-primary-600/20 hover:text-primary-400 transition-all"><Facebook size={18} /></a>
               <a href="#" className="p-2 bg-white/5 rounded-lg hover:bg-primary-600/20 hover:text-primary-400 transition-all"><Twitter size={18} /></a>
               <a href="#" className="p-2 bg-white/5 rounded-lg hover:bg-primary-600/20 hover:text-primary-400 transition-all"><Linkedin size={18} /></a>
               <a href="#" className="p-2 bg-white/5 rounded-lg hover:bg-primary-600/20 hover:text-primary-400 transition-all"><Github size={18} /></a>
            </div>
          </div>

          {/* Quick Links */}
          <div className="col-span-1 space-y-6">
            <h4 className="text-white font-bold text-lg">Platform</h4>
            <div className="flex flex-col space-y-4">
              <Link to="/" className="hover:text-primary-400 transition-all text-sm">Home</Link>
              <Link to="/about" className="hover:text-primary-400 transition-all text-sm">About Us</Link>
              <a href="#features" className="hover:text-primary-400 transition-all text-sm">Features</a>
              <a href="#" className="hover:text-primary-400 transition-all text-sm">Pricing</a>
            </div>
          </div>

          {/* Support Links */}
          <div className="col-span-1 space-y-6">
            <h4 className="text-white font-bold text-lg">Legal</h4>
            <div className="flex flex-col space-y-4">
              <a href="#" className="hover:text-primary-400 transition-all text-sm">Terms of Service</a>
              <a href="#" className="hover:text-primary-400 transition-all text-sm">Privacy Policy</a>
              <a href="#" className="hover:text-primary-400 transition-all text-sm">Cookie Policy</a>
              <a href="#" className="hover:text-primary-400 transition-all text-sm">Security</a>
            </div>
          </div>

          {/* Contact */}
          <div className="col-span-1 space-y-6">
            <h4 className="text-white font-bold text-lg">Contact Us</h4>
            <p className="text-sm">Questions? Reach out to our dedicated support team 24/7.</p>
            <div className="flex items-center space-x-3 text-sm group hover:text-primary-400 transition-all cursor-pointer">
              <div className="p-2 bg-white/5 rounded-lg group-hover:bg-primary-600/20 group-hover:text-primary-400 transition-all">
                <Mail size={18} />
              </div>
              <span>support@alms.io</span>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center text-xs space-y-4 md:space-y-0">
          <p>© 2025 ALMS. All rights reserved.</p>
          <div className="flex items-center space-x-1 grayscale hover:grayscale-0 transition-all duration-500 opacity-50 hover:opacity-100">
             <span>Built with</span>
             <span className="font-bold text-blue-400">Django</span>
             <span>+</span>
             <span className="font-bold text-teal-400">React</span>
             <span>+</span>
             <span className="font-bold text-purple-400 italic">Advanced AI</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
