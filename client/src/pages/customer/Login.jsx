import { useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import httpClient from '../../services/api/httpClient.js';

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
	const [values, setValues] = useState(initialValues);
	const [errors, setErrors] = useState({});
	const [isSubmitting, setIsSubmitting] = useState(false);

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
			// Axios integration placeholder.
			// Uncomment this call when backend auth logic is ready:
			// await httpClient.post('/auth/login', {
			//   email: values.email,
			//   password: values.password
			// });

			await new Promise((resolve) => setTimeout(resolve, 1100));
			toast.success('Login UI validated. Backend auth hookup pending.');
		} catch (_error) {
			toast.error('Unable to sign in right now. Please try again.');
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<motion.section
			initial={{ opacity: 0, y: 18 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
			className="mx-auto w-full max-w-md pb-20"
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

				<form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4 rounded-[24px] bg-white/85 p-4 sm:p-5">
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
						<input
							id="password"
							name="password"
							type="password"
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

					<motion.button
						type="submit"
						disabled={isSubmitting}
						whileTap={{ scale: 0.98 }}
						className="mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
					>
						{isSubmitting ? 'Signing In...' : 'Sign In'}
					</motion.button>

					<p className="text-center text-sm text-stone-700">
						New customer?{' '}
						<Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">
							Create account
						</Link>
					</p>
				</form>
			</div>
		</motion.section>
	);
}

export default Login;
