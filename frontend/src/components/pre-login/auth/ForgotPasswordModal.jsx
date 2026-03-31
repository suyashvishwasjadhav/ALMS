import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { X, Loader2 } from 'lucide-react';

import { authService } from '../../../services/authService';
import { useAuthStore } from '../../../store/authStore';
import { profileCompletionSchema } from '../../../utils/validationSchemas';

const OTP_EXPIRY_KEY = 'alms_pwd_reset_otp_expires_at';
const OTP_RESEND_SEC = 60;
const OTP_TTL_MS = 10 * 60 * 1000;

export default function ForgotPasswordModal({ open, onClose, prefillEmail = '' }) {
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState(prefillEmail);
  const [emailLoading, setEmailLoading] = useState(false);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [otpExpiresAt, setOtpExpiresAt] = useState(null);
  const [resendReadyAt, setResendReadyAt] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const inputRefs = useRef([]);
  const otpVerifyFired = useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset: resetPwdForm,
  } = useForm({
    resolver: zodResolver(profileCompletionSchema),
  });

  const resetModal = useCallback(() => {
    setStep(1);
    setEmail('');
    setDigits(['', '', '', '', '', '']);
    setResetToken('');
    setOtpExpiresAt(null);
    setResendReadyAt(0);
    otpVerifyFired.current = false;
    resetPwdForm();
    sessionStorage.removeItem(OTP_EXPIRY_KEY);
  }, [resetPwdForm]);

  useEffect(() => {
    if (!open) {
      resetModal();
      return;
    }
    if (step === 2) {
      const stored = sessionStorage.getItem(OTP_EXPIRY_KEY);
      if (stored) {
        const t = parseInt(stored, 10);
        if (!Number.isNaN(t)) setOtpExpiresAt(t);
      }
    }
  }, [open, step, resetModal]);

  useEffect(() => {
    if (step !== 2 || !otpExpiresAt) return undefined;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [step, otpExpiresAt]);

  const otpRemainingSec = otpExpiresAt
    ? Math.max(0, Math.ceil((otpExpiresAt - nowTick) / 1000))
    : 0;
  const resendSec = Math.max(0, Math.ceil((resendReadyAt - nowTick) / 1000));

  const sendOtpRequest = async (targetEmail) => {
    setEmailLoading(true);
    try {
      await authService.requestPasswordReset(targetEmail);
      toast.success('If this email is registered, you will receive an OTP shortly.');
      const exp = Date.now() + OTP_TTL_MS;
      sessionStorage.setItem(OTP_EXPIRY_KEY, String(exp));
      setOtpExpiresAt(exp);
      setResendReadyAt(Date.now() + OTP_RESEND_SEC * 1000);
      setStep(2);
    } catch {
      /* api interceptor */
    } finally {
      setEmailLoading(false);
    }
  };

  const onSendEmail = async (e) => {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      toast.error('Enter a valid email.');
      return;
    }
    await sendOtpRequest(em);
  };

  useEffect(() => {
    const code = digits.join('');
    if (step !== 2 || code.length !== 6 || !email) {
      if (code.length < 6) otpVerifyFired.current = false;
      return;
    }
    if (otpVerifyFired.current) return;
    otpVerifyFired.current = true;
    let cancelled = false;
    (async () => {
      setVerifyLoading(true);
      try {
        const res = await authService.verifyOTP(email, code);
        const token = res.data?.data?.reset_token;
        if (cancelled) return;
        if (!token) {
          toast.error('Verification failed.');
          otpVerifyFired.current = false;
          return;
        }
        setResetToken(token);
        sessionStorage.removeItem(OTP_EXPIRY_KEY);
        setStep(3);
      } catch {
        otpVerifyFired.current = false;
      } finally {
        if (!cancelled) setVerifyLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [digits, step, email]);

  const setDigit = (i, val) => {
    const v = val.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[i] = v;
    setDigits(next);
    if (v && i < 5) inputRefs.current[i + 1]?.focus();
  };

  const onOtpPaste = (e) => {
    const t = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
    if (t.length) {
      e.preventDefault();
      const arr = t.split('').concat(Array(6).fill('')).slice(0, 6);
      setDigits(arr);
      const idx = Math.min(t.length, 5);
      inputRefs.current[idx]?.focus();
    }
  };

  const onResetPassword = async (data) => {
    try {
      await authService.resetPassword(resetToken, data.password, data.confirm_password);
      toast.success('Password reset successfully. Sign in with your new password.');
      clearAuth();
      onClose();
    } catch {
      /* interceptor */
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 relative max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          className="absolute top-4 right-4 p-2 rounded-xl text-surface-500 hover:bg-surface-100"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {step === 1 && (
          <>
            <h2 className="text-xl font-black text-surface-900 mb-2 pr-8">Reset your password</h2>
            <p className="text-sm text-surface-600 mb-6">We&apos;ll email a 6-digit code if this address is registered.</p>
            <form onSubmit={onSendEmail} className="space-y-4">
              <input
                type="email"
                className="w-full border border-surface-200 rounded-2xl px-4 py-3 text-surface-900"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
              <button
                type="submit"
                disabled={emailLoading}
                className="w-full bg-primary-600 text-white font-bold py-3 rounded-2xl flex justify-center items-center gap-2"
              >
                {emailLoading ? <Loader2 className="animate-spin" size={20} /> : 'Send OTP'}
              </button>
            </form>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-xl font-black text-surface-900 mb-2 pr-8">Enter OTP</h2>
            <p className="text-sm text-surface-600 mb-2">
              Code sent to <strong>{email}</strong>. Expires in {Math.floor(otpRemainingSec / 60)}:
              {(otpRemainingSec % 60).toString().padStart(2, '0')}
            </p>
            <div
              className="flex gap-2 justify-center my-6"
              onPaste={onOtpPaste}
            >
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    inputRefs.current[i] = el;
                  }}
                  inputMode="numeric"
                  maxLength={1}
                  className="w-10 h-12 text-center text-lg font-bold border-2 border-surface-200 rounded-xl"
                  value={d}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !digits[i] && i > 0) inputRefs.current[i - 1]?.focus();
                  }}
                />
              ))}
            </div>
            {verifyLoading && (
              <div className="flex justify-center mb-4">
                <Loader2 className="animate-spin text-primary-600" />
              </div>
            )}
            <button
              type="button"
              disabled={resendSec > 0 || emailLoading}
              onClick={() => sendOtpRequest(email)}
              className="w-full text-sm text-primary-600 font-bold py-2 disabled:text-surface-400"
            >
              {resendSec > 0 ? `Resend OTP in ${resendSec}s` : 'Resend OTP'}
            </button>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-xl font-black text-surface-900 mb-2 pr-8">Set new password</h2>
            <p className="text-sm text-surface-600 mb-6">Use a strong password you haven&apos;t used here before.</p>
            <form onSubmit={handleSubmit(onResetPassword)} className="space-y-4">
              <div>
                <input
                  type="password"
                  className="w-full border border-surface-200 rounded-2xl px-4 py-3"
                  placeholder="New password"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>
                )}
              </div>
              <div>
                <input
                  type="password"
                  className="w-full border border-surface-200 rounded-2xl px-4 py-3"
                  placeholder="Confirm password"
                  {...register('confirm_password')}
                />
                {errors.confirm_password && (
                  <p className="text-red-500 text-xs mt-1">{errors.confirm_password.message}</p>
                )}
              </div>
              <button type="submit" className="w-full bg-primary-600 text-white font-bold py-3 rounded-2xl">
                Reset password
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
