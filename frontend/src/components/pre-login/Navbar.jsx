import React, { useState, useEffect } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { GraduationCap, Menu, X, ArrowRight } from 'lucide-react';

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [prevScrollPos, setPrevScrollPos] = useState(0);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollPos = window.pageYOffset;
      const isVisible = prevScrollPos > currentScrollPos || currentScrollPos < 80;
      setIsVisible(isVisible);
      setPrevScrollPos(currentScrollPos);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [prevScrollPos]);

  useEffect(() => {
    setIsOpen(false);
  }, [location]);

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-transform duration-300 ${isVisible ? 'translate-y-0' : '-translate-y-full'} backdrop-blur-md bg-white/80 border-b border-surface-200/50`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          {/* Logo */}
          <Link to="/" className="flex items-center space-x-2 group">
            <GraduationCap className="h-8 w-8 text-primary-600 transition-transform group-hover:scale-110" />
            <span className="text-3xl font-extrabold bg-gradient-to-r from-primary-600 to-primary-900 bg-clip-text text-transparent italic tracking-tighter">
              ALMS
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center space-x-12">
            <NavLink to="/" className={({ isActive }) => `text-sm font-semibold tracking-wide transition-all hover:text-primary-600 relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[2px] after:bg-primary-600 after:transition-all hover:after:w-full ${isActive ? 'text-primary-600 after:w-full' : 'text-surface-800'}`}>
              Home
            </NavLink>
            <NavLink to="/about" className={({ isActive }) => `text-sm font-semibold tracking-wide transition-all hover:text-primary-600 relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[2px] after:bg-primary-600 after:transition-all hover:after:w-full ${isActive ? 'text-primary-600 after:w-full' : 'text-surface-800'}`}>
              About Us
            </NavLink>
            <a href="#features" className="text-sm font-semibold tracking-wide text-surface-800 transition-all hover:text-primary-600 relative after:content-[''] after:absolute after:bottom-[-4px] after:left-0 after:w-0 after:h-[2px] after:bg-primary-600 after:transition-all hover:after:w-full">
              Features
            </a>
          </div>

          {/* Login/Signup Buttons */}
          <div className="hidden md:flex items-center space-x-4">
            <Link to="/login" className="px-6 py-2.5 text-sm font-bold text-primary-600 border border-primary-500 rounded-xl hover:bg-primary-50 transition-all shadow-sm active:scale-95">
              Login
            </Link>
            <Link to="/signup" className="px-6 py-2.5 text-sm font-bold text-white bg-primary-600 rounded-xl hover:bg-primary-700 transition-all shadow-lg shadow-primary-200 active:scale-95 flex items-center space-x-2">
              <span>Sign Up</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="text-surface-800 hover:text-primary-600 focus:outline-none p-2 rounded-lg transition-colors hover:bg-surface-100"
            >
              {isOpen ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      <div className={`md:hidden absolute top-20 left-0 right-0 bg-white border-b border-surface-200 overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-screen opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="px-4 pt-4 pb-8 space-y-6">
          <div className="flex flex-col space-y-4">
            <Link to="/" className="text-lg font-bold text-surface-800 py-2 border-b border-surface-50">Home</Link>
            <Link to="/about" className="text-lg font-bold text-surface-800 py-2 border-b border-surface-50">About Us</Link>
            <a href="#features" className="text-lg font-bold text-surface-800 py-2 border-b border-surface-50">Features</a>
          </div>
          <div className="flex flex-col space-y-4 pt-4">
            <Link to="/login" className="w-full text-center py-4 text-primary-600 font-bold border-2 border-primary-500 rounded-2xl hover:bg-primary-50 transition-all">
              Login
            </Link>
            <Link to="/signup" className="w-full text-center py-4 bg-primary-600 text-white font-bold rounded-2xl shadow-xl shadow-primary-200 hover:bg-primary-700 transition-all">
              Sign Up
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
