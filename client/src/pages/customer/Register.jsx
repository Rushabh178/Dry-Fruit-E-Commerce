import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import PasswordInput from '../../components/ui/PasswordInput';

const initialValues = {
	fullName: '',
	email: '',
	password: '',
	confirmPassword: ''
};

function validate(values) {
	const errors = {};

	if (!values.fullName.trim()) {
		errors.fullName = 'Full name is required.';
	} else if (values.fullName.trim().length < 2) {
		errors.fullName = 'Full name must be at least 2 characters.';
	}

	if (!values.email.trim()) {
		errors.email = 'Email is required.';
	} else if (!/^\S+@\S+\.\S+$/.test(values.email)) {
		errors.email = 'Please enter a valid email address.';
	}

	if (!values.password) {
		errors.password = 'Password is required.';
	} else if (values.password.length < 8) {
		errors.password = 'Password must be at least 8 characters.';
	} else if (!/[A-Z]/.test(values.password) || !/[0-9]/.test(values.password)) {
		errors.password = 'Use at least one uppercase letter and one number.';
	}

	if (!values.confirmPassword) {
		errors.confirmPassword = 'Please confirm your password.';
	} else if (values.confirmPassword !== values.password) {
		errors.confirmPassword = 'Passwords do not match.';
	}

	return errors;
}

function RegisterPage() {
	const navigate = useNavigate();
	const location = useLocation();
	const { register } = useAuth();
	const from = location.state?.from;
	const redirectTo = from?.pathname ? `${from.pathname}${from.search || ''}${from.hash || ''}` : '/';
	const [values, setValues] = useState(initialValues);
	const [errors, setErrors] = useState({});
	const [isSubmitting, setIsSubmitting] = useState(false);

	const passwordStrength = useMemo(() => {
		const password = values.password || '';

		let score = 0;
		if (password.length >= 8) score += 1;
		if (/[A-Z]/.test(password)) score += 1;
		if (/[0-9]/.test(password)) score += 1;
		if (/[^A-Za-z0-9]/.test(password)) score += 1;

		if (score <= 1) return { label: 'Weak', tone: 'bg-rose-400', width: 'w-1/4' };
		if (score === 2) return { label: 'Fair', tone: 'bg-amber-400', width: 'w-2/4' };
		if (score === 3) return { label: 'Good', tone: 'bg-emerald-500', width: 'w-3/4' };
		return { label: 'Strong', tone: 'bg-emerald-600', width: 'w-full' };
	}, [values.password]);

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
			toast.error('Please correct the highlighted fields.');
			return;
		}

		setIsSubmitting(true);

		try {
			await register({
				fullName: values.fullName.trim(),
				email: values.email.trim().toLowerCase(),
				password: values.password
			});

			toast.success('Account created successfully. Welcome to NutriGold.');
			navigate(redirectTo, { replace: true });
		} catch (error) {
			toast.error(error?.response?.data?.message || error?.message || 'Unable to create account right now.');
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<motion.section
			initial={{ opacity: 0, y: 18 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
			className="mx-auto w-full max-w-md pb-24"
			aria-labelledby="customer-register-title"
		>
			<div className="premium-shell overflow-hidden rounded-[30px] p-4 sm:p-5">
				<div className="rounded-[24px] bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-5 text-brand-50 sm:p-7">
					<p className="premium-chip inline-flex px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-100">
						Join NutriGold
					</p>
					<h1 id="customer-register-title" className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
						Create Your Account
					</h1>
					<p className="mt-2 text-sm text-brand-100/90">
						Save your wishlist, track orders, and enjoy a seamless premium shopping experience.
					</p>
				</div>

				<form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4 rounded-[24px] bg-white/88 p-4 sm:p-5">
					<div className="space-y-1.5">
						<label htmlFor="fullName" className="text-sm font-semibold text-brand-900">
							Full Name
						</label>
						<input
							id="fullName"
							name="fullName"
							type="text"
							autoComplete="name"
							value={values.fullName}
							onChange={handleChange}
							aria-invalid={Boolean(errors.fullName)}
							aria-describedby={errors.fullName ? 'fullName-error' : undefined}
							className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
							placeholder="Your full name"
						/>
						{errors.fullName ? (
							<p id="fullName-error" className="text-xs font-medium text-rose-700">
								{errors.fullName}
							</p>
						) : null}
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
						<label htmlFor="password" className="text-sm font-semibold text-brand-900">
							Password
						</label>
						<PasswordInput
							id="password"
							name="password"
							autoComplete="new-password"
							value={values.password}
							onChange={handleChange}
							aria-invalid={Boolean(errors.password)}
							aria-describedby={errors.password ? 'password-error' : 'password-strength'}
							className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
							placeholder="Create a strong password"
						/>
						<div id="password-strength" className="space-y-1 pt-1">
							<div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
								<motion.div
									layout
									className={`h-full rounded-full ${passwordStrength.tone} ${passwordStrength.width}`}
									transition={{ type: 'spring', stiffness: 240, damping: 24 }}
								/>
							</div>
							<p className="text-[11px] font-medium uppercase tracking-[0.12em] text-stone-500">
								Strength: {passwordStrength.label}
							</p>
						</div>
						{errors.password ? (
							<p id="password-error" className="text-xs font-medium text-rose-700">
								{errors.password}
							</p>
						) : null}
					</div>

					<div className="space-y-1.5">
						<label htmlFor="confirmPassword" className="text-sm font-semibold text-brand-900">
							Confirm Password
						</label>
						<PasswordInput
							id="confirmPassword"
							name="confirmPassword"
							autoComplete="new-password"
							value={values.confirmPassword}
							onChange={handleChange}
							aria-invalid={Boolean(errors.confirmPassword)}
							aria-describedby={errors.confirmPassword ? 'confirm-password-error' : undefined}
							className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/65 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
							placeholder="Re-enter your password"
						/>
						{errors.confirmPassword ? (
							<p id="confirm-password-error" className="text-xs font-medium text-rose-700">
								{errors.confirmPassword}
							</p>
						) : null}
					</div>

					<motion.button
						type="submit"
						disabled={isSubmitting}
						whileTap={{ scale: 0.98 }}
						className="mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
					>
						{isSubmitting ? 'Creating Account...' : 'Create Account'}
					</motion.button>

					<p className="text-center text-sm text-stone-700">
						Already have an account?{' '}
						<Link to="/login" state={location.state} className="font-semibold text-brand-700 hover:text-brand-800">
							Sign in
						</Link>
					</p>
				</form>
			</div>
		</motion.section>
	);
}

export default RegisterPage;
