import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/pre-login/auth/AuthLayout';
import SignUpStep1 from '../components/pre-login/auth/SignUpStep1';
import SignUpStep2 from '../components/pre-login/auth/SignUpStep2';
import { useAuthStore } from '../store/authStore';

const SignUpPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const stepParam = searchParams.get('step');
  const googleTempProfile = useAuthStore((s) => s.googleTempProfile);
  
  // Local state for step management
  const [step, setStep] = useState(stepParam === '2' && googleTempProfile ? 2 : 1);

  useEffect(() => {
    // If attempting to access step 2 without google profile, force back to step 1
    if (stepParam === '2') {
      if (!googleTempProfile) {
        navigate('/signup', { replace: true });
        setStep(1);
      } else {
        setStep(2);
      }
    } else {
      setStep(1);
    }
  }, [stepParam, googleTempProfile, navigate]);

  return (
    <AuthLayout 
       title={step === 1 ? "Start your journey." : "Establish your workspace."}
       subtitle={step === 1 ? "Create an account for your institution in less than 2 minutes." : "Tell us about your organisation and set a secure master key."}
    >
      {step === 1 ? <SignUpStep1 /> : <SignUpStep2 />}
    </AuthLayout>
  );
};

export default SignUpPage;
