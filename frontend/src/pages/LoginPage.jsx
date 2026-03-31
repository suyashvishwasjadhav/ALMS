import React from 'react';
import AuthLayout from '../components/pre-login/auth/AuthLayout';
import LoginForm from '../components/pre-login/auth/LoginForm';

const LoginPage = () => {
  return (
    <AuthLayout 
       title="Welcome back."
       subtitle="Enter your security credentials to access your academy workspace."
    >
      <LoginForm />
    </AuthLayout>
  );
};

export default LoginPage;
