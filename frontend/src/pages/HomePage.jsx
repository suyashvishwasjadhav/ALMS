import React from 'react';
import Navbar from '../components/pre-login/Navbar';
import Footer from '../components/pre-login/Footer';
import HeroSection from '../components/pre-login/home/HeroSection';
import FeaturesSection from '../components/pre-login/home/FeaturesSection';
import HowItWorksSection from '../components/pre-login/home/HowItWorksSection';
import StatsSection from '../components/pre-login/home/StatsSection';
import CTASection from '../components/pre-login/home/CTASection';

const HomePage = () => {
  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main>
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <StatsSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
};

export default HomePage;
