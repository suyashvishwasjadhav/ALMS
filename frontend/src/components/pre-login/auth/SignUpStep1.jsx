import React from 'react';
import { Link } from 'react-router-dom';
import GoogleOAuthButton from './GoogleOAuthButton';
import { ShieldCheck, Mail } from 'lucide-react';

const SignUpStep1 = () => {
  return (
    <div className="space-y-12">
        <div className="space-y-4">
           <h3 className="text-3xl font-black text-surface-900 tracking-tight italic">
              Step 1 of 2
           </h3>
           <p className="text-lg text-surface-600 font-medium">
              We use Google to verify your identity and ensure institutional integrity.
           </p>
        </div>

        <GoogleOAuthButton flow="signup" label="Continue with Google" />

        <div className="pt-10 border-t border-surface-100 space-y-6">
           <div className="flex items-center space-x-3 text-surface-500 font-bold group">
              <div className="p-2 bg-surface-50 rounded-lg group-hover:bg-primary-50 group-hover:text-primary-600 transition-colors">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="text-sm">Verified institution registration</span>
           </div>
           <div className="flex items-center space-x-3 text-surface-500 font-bold group">
              <div className="p-2 bg-surface-50 rounded-lg group-hover:bg-primary-50 group-hover:text-primary-600 transition-colors">
                <Mail className="w-5 h-5" />
              </div>
              <span className="text-sm">Instant email activation</span>
           </div>
        </div>

        <div className="text-center pt-2">
          <p className="text-surface-600 font-bold text-sm">
            Already have an account?{' '}
            <Link
              to="/login"
              className="text-primary-600 hover:text-primary-800 font-black underline underline-offset-4 decoration-2 transition-colors"
            >
              Log in
            </Link>
          </p>
        </div>

        <p className="text-xs text-surface-400 font-bold leading-relaxed">
           By continuing, you agree to our <span className="text-primary-600 underline">Terms of Service</span> and <span className="text-primary-600 underline">Privacy Policy</span>. We only request basic profile access.
        </p>
    </div>
  );
};

export default SignUpStep1;
