import { motion } from 'framer-motion';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import authService from '../services/authService.js';

// Step 1 – email input
// Step 2 – OTP + new password input

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isSendingAgain, setIsSendingAgain] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const handleRequestOtp = async (event) => {
    event.preventDefault();
    setEmailError('');

    const trimmed = email.trim();
    if (!trimmed || !/^\S+@\S+\.\S+$/.test(trimmed)) {
      setEmailError('Enter a valid email address.');
      return;
    }

    setIsSending(true);
    try {
      await authService.forgotPassword(trimmed);
      toast.success('OTP sent! Check your inbox (or server console in dev mode).');
      setStep(2);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to send OTP. Try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleResendOtp = async () => {
    const trimmed = email.trim();
    if (!trimmed) return;
    setIsSendingAgain(true);
    try {
      await authService.forgotPassword(trimmed);
      toast.success('A new OTP has been sent.');
      setOtp('');
      setOtpError('');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to resend OTP.');
    } finally {
      setIsSendingAgain(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setOtpError('');
    setPasswordError('');

    const trimmedOtp = otp.trim();
    if (!trimmedOtp || trimmedOtp.length !== 6 || !/^\d{6}$/.test(trimmedOtp)) {
      setOtpError('Enter the 6-digit OTP from your email.');
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setIsResetting(true);
    try {
      await authService.resetPassword({ email: email.trim(), otp: trimmedOtp, newPassword });
      toast.success('Password reset! You can now sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      const msg = error?.response?.data?.message || 'Unable to reset password.';
      if (/otp|invalid|expired/i.test(msg)) {
        setOtpError(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto w-full max-w-md pb-24"
    >
      <div className="premium-shell overflow-hidden rounded-[30px] p-4 sm:p-5">
        <div className="rounded-[24px] bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-5 text-brand-50 sm:p-7">
          <p className="premium-chip inline-flex px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-100">
            Account Recovery
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
            {step === 1 ? 'Forgot Password' : 'Enter OTP'}
          </h1>
          <p className="mt-2 text-sm text-brand-100/90">
            {step === 1
              ? "Enter your registered email. We'll send you a 6-digit OTP."
              : `We sent a 6-digit code to ${email}. Enter it below along with your new password.`}
          </p>
        </div>

        {step === 1 ? (
          <form onSubmit={handleRequestOtp} className="mt-4 space-y-4 rounded-[24px] bg-white/88 p-4 sm:p-5" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="recovery-email" className="text-sm font-semibold text-brand-900">
                Email Address
              </label>
              <input
                id="recovery-email"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailError(''); }}
                placeholder="you@example.com"
                autoComplete="email"
                aria-invalid={Boolean(emailError)}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
              />
              {emailError ? <p className="text-xs font-medium text-rose-700">{emailError}</p> : null}
            </div>

            <motion.button
              type="submit"
              disabled={isSending}
              whileTap={{ scale: 0.98 }}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSending ? 'Sending OTP...' : 'Send OTP'}
            </motion.button>

            <p className="text-center text-sm text-stone-700">
              Back to{' '}
              <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
                Login
              </Link>
            </p>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="mt-4 space-y-4 rounded-[24px] bg-white/88 p-4 sm:p-5" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="otp-code" className="text-sm font-semibold text-brand-900">
                6-Digit OTP
              </label>
              <input
                id="otp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setOtpError(''); }}
                placeholder="123456"
                aria-invalid={Boolean(otpError)}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-center text-lg font-semibold tracking-[0.4em] text-brand-900 outline-none transition focus:border-brand-500"
              />
              {otpError ? <p className="text-xs font-medium text-rose-700">{otpError}</p> : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-password" className="text-sm font-semibold text-brand-900">
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => { setNewPassword(e.target.value); setPasswordError(''); }}
                placeholder="At least 6 characters"
                autoComplete="new-password"
                aria-invalid={Boolean(passwordError)}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="text-sm font-semibold text-brand-900">
                Confirm Password
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setPasswordError(''); }}
                placeholder="Repeat new password"
                autoComplete="new-password"
                aria-invalid={Boolean(passwordError)}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
              />
              {passwordError ? <p className="text-xs font-medium text-rose-700">{passwordError}</p> : null}
            </div>

            <motion.button
              type="submit"
              disabled={isResetting}
              whileTap={{ scale: 0.98 }}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isResetting ? 'Resetting Password...' : 'Reset Password'}
            </motion.button>

            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="font-semibold text-brand-700 hover:text-brand-800"
              >
                ← Change Email
              </button>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={isSendingAgain}
                className="font-semibold text-stone-500 hover:text-brand-700 disabled:opacity-60"
              >
                {isSendingAgain ? 'Sending...' : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}
      </div>
    </motion.section>
  );
}

export default ForgotPasswordPage;


export default ForgotPasswordPage;