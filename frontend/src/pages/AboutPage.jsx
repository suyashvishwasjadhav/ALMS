import React from 'react';
import Navbar from '../components/pre-login/Navbar';
import Footer from '../components/pre-login/Footer';
import AboutHero from '../components/pre-login/about/AboutHero';
import MissionSection from '../components/pre-login/about/MissionSection';
import TechStackSection from '../components/pre-login/about/TechStackSection';

const AboutPage = () => {
  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main>
        <AboutHero />
        <MissionSection />
        <TechStackSection />
      </main>
      <Footer />
    </div>
  );
};

export default AboutPage;
