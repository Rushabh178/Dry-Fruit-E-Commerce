import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { signInWithGooglePopup } from '../../services/auth/firebaseAuth.js';
import PasswordInput from '../../components/ui/PasswordInput';

const initialValues = {
	email: '',
	password: ''
};

function validate(values) {
	const errors = {};

	if (!values.email.trim()) {
		errors.email = 'Email is required.';
	} else if (!/^\S+@\S+\.\S+$/.test(values.email)) {
		errors.email = 'Please enter a valid email address.';
	}

	if (!values.password) {
		errors.password = 'Password is required.';
	} else if (values.password.length < 6) {
		errors.password = 'Password must be at least 6 characters.';
	}

	return errors;
}

function Login() {
	const navigate = useNavigate();
	const location = useLocation();
	const { isAuthenticated, login, loginWithGoogle } = useAuth();
	// Where to go after signing in (e.g. back to /checkout). Defaults to home.
	const from = location.state?.from;
	const redirectTo = from?.pathname ? `${from.pathname}${from.search || ''}${from.hash || ''}` : '/';
	const [rememberMe, setRememberMe] = useState(true);
	const [values, setValues] = useState(initialValues);
	const [errors, setErrors] = useState({});
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [isGoogleLoading, setIsGoogleLoading] = useState(false);

	useEffect(() => {
		if (isAuthenticated) {
			navigate(redirectTo, { replace: true });
		}
	}, [isAuthenticated, navigate, redirectTo]);

	const handleChange = (event) => {
		const { name, value } = event.target;
		setValues((current) => ({
			...current,
			[name]: value
		}));

		setErrors((current) => ({
			...current,
			[name]: ''
		}));
	};

	const handleSubmit = async (event) => {
		event.preventDefault();

		const nextErrors = validate(values);
		if (Object.keys(nextErrors).length > 0) {
			setErrors(nextErrors);
			toast.error('Please fix the highlighted fields.');
			return;
		}

		setIsSubmitting(true);

		try {
			await login({
				email: values.email,
				password: values.password
			}, { rememberMe });

			toast.success('Signed in successfully.');
			navigate(redirectTo, { replace: true });
		} catch (error) {
			toast.error(error?.response?.data?.message || error?.message || 'Unable to sign in right now. Please try again.');
		} finally {
			setIsSubmitting(false);
		}
	};

	const handleGoogleLogin = async () => {
		setIsGoogleLoading(true);
		try {
			const googleAuthPayload = await signInWithGooglePopup();
			const session = await loginWithGoogle(googleAuthPayload, { rememberMe });

			toast.success(`Welcome ${session.user?.fullName || 'back'}!`);
			navigate(redirectTo, { replace: true });
		} catch (error) {
			if (error?.code === 'auth/popup-closed-by-user') {
				toast('Google sign-in cancelled.', { icon: 'ℹ️' });
				return;
			}

			if (error?.code === 'firebase/config-missing') {
				toast.error('Firebase auth is not configured. Set Firebase env variables.');
				return;
			}

			if (error?.code === 'firebase/config-placeholder') {
				toast.error('Firebase env values are placeholders. Add real VITE_FIREBASE_* values.');
				return;
			}

			if (error?.code === 'firebase/configuration-not-found') {
				toast.error('Firebase project/auth config not found for this API key. Check Firebase Console setup.');
				return;
			}

			if (error?.response?.status === 404) {
				toast.error('Google auth callback endpoint is not available on backend yet (/auth/google).');
				return;
			}

			toast.error(error?.response?.data?.message || error?.message || 'Unable to sign in with Google right now.');
		} finally {
			setIsGoogleLoading(false);
		}
	};

	return (
		<motion.section
			initial={{ opacity: 0, y: 18 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
			className="mx-auto w-full max-w-md pb-24"
			aria-labelledby="customer-login-title"
		>
			<div className="premium-shell overflow-hidden rounded-[28px] p-4 sm:p-5">
				<div className="rounded-[24px] bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-5 text-brand-50 sm:p-7">
					<p className="premium-chip inline-flex px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-100">
						Welcome Back
					</p>
					<h1 id="customer-login-title" className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
						Customer Login
					</h1>
					<p className="mt-2 text-sm text-brand-100/90">
						Sign in to view your orders, wishlist, and checkout faster.
					</p>
				</div>

				<form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4 rounded-[24px] bg-white/88 p-4 sm:p-5">
					<motion.button
						type="button"
						onClick={handleGoogleLogin}
						disabled={isGoogleLoading || isSubmitting}
						whileTap={{ scale: 0.98 }}
						whileHover={{ y: -1 }}
						className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-900 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-70"
					>
						<svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
							<path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.8-6-6.2s2.7-6.2 6-6.2c1.9 0 3.2.8 4 1.5l2.7-2.6C17 2.9 14.7 2 12 2 6.9 2 2.8 6.4 2.8 11.8S6.9 21.6 12 21.6c6.9 0 8.6-5 8.6-7.6 0-.5 0-.9-.1-1.2H12z" />
						</svg>
						{isGoogleLoading ? 'Connecting Google...' : 'Continue with Google'}
					</motion.button>

					<div className="relative py-1">
						<div className="h-px w-full bg-brand-100" />
						<span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
							or
						</span>
					</div>

					<div className="space-y-1.5">
						<label htmlFor="email" className="text-sm font-semibold text-brand-900">
							Email
						</label>
						<input
							id="email"
							name="email"
							type="email"
							autoComplete="email"
							value={values.email}
							onChange={handleChange}
							aria-invalid={Boolean(errors.email)}
							aria-describedby={errors.email ? 'email-error' : undefined}
							className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
							placeholder="you@example.com"
						/>
						{errors.email ? (
							<p id="email-error" className="text-xs font-medium text-rose-700">
								{errors.email}
							</p>
						) : null}
					</div>

					<div className="space-y-1.5">
						<div className="flex items-center justify-between gap-3">
							<label htmlFor="password" className="text-sm font-semibold text-brand-900">
								Password
							</label>
							<Link to="/forgot-password" className="text-xs font-semibold text-brand-700 hover:text-brand-800">
								Forgot password?
							</Link>
						</div>
						<PasswordInput
							id="password"
							name="password"
							autoComplete="current-password"
							value={values.password}
							onChange={handleChange}
							aria-invalid={Boolean(errors.password)}
							aria-describedby={errors.password ? 'password-error' : undefined}
							className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
							placeholder="Enter your password"
						/>
						{errors.password ? (
							<p id="password-error" className="text-xs font-medium text-rose-700">
								{errors.password}
							</p>
						) : null}
					</div>

					<label className="flex items-center gap-2 text-sm text-stone-700">
						<input
							type="checkbox"
							checked={rememberMe}
							onChange={(event) => setRememberMe(event.target.checked)}
							className="h-4 w-4 rounded border-brand-300 text-brand-700 focus:ring-brand-500"
						/>
						<span>Remember me on this device</span>
					</label>

					<motion.button
						type="submit"
						disabled={isSubmitting || isGoogleLoading}
						whileTap={{ scale: 0.98 }}
						className="mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
					>
						{isSubmitting ? 'Signing In...' : 'Sign In'}
					</motion.button>

					<p className="text-center text-sm text-stone-700">
						New customer?{' '}
						<Link to="/register" state={location.state} className="font-semibold text-brand-700 hover:text-brand-800">
							Create account
						</Link>
					</p>
				</form>
			</div>
		</motion.section>
	);
}

export default Login;
