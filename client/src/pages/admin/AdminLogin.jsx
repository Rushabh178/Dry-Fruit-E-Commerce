import { useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useLocation, useNavigate } from 'react-router-dom';
import { loginAdmin } from '../../services/admin/adminDashboardApi.js';
import { ROLE_HOME } from '../../services/admin/adminSession.js';
import PasswordInput from '../../components/ui/PasswordInput';

const initialForm = {
	email: '',
	password: ''
};

function validate(form) {
	const errors = {};

	if (!form.email.trim()) {
		errors.email = 'Admin email is required.';
	} else if (!/^\S+@\S+\.\S+$/.test(form.email)) {
		errors.email = 'Enter a valid admin email.';
	}

	if (!form.password) {
		errors.password = 'Password is required.';
	} else if (form.password.length < 6) {
		errors.password = 'Password must be at least 6 characters.';
	}

	return errors;
}

function AdminLogin() {
	const navigate = useNavigate();
	const location = useLocation();
	const [form, setForm] = useState(initialForm);
	const [errors, setErrors] = useState({});
	const [isSubmitting, setIsSubmitting] = useState(false);

	const handleChange = (event) => {
		const { name, value } = event.target;

		setForm((current) => ({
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

		const nextErrors = validate(form);
		if (Object.keys(nextErrors).length > 0) {
			setErrors(nextErrors);
			toast.error('Please correct the form fields.');
			return;
		}

		setIsSubmitting(true);

		try {
			const session = await loginAdmin({
				email: form.email.trim().toLowerCase(),
				password: form.password
			});

			const token = session?.token;
			const user = session?.user;

			if (!token || !user) {
				throw new Error('Invalid login response.');
			}

			localStorage.setItem('admin_access_token', token);
			toast.success('Admin login successful.');
			const roleHome = ROLE_HOME[user.role] || '/admin/dashboard';
			const requested = location.state?.from?.pathname;
			// Only honour the requested page when it belongs to this role's area.
			const sameArea = requested && (user.role === 'delivery' ? requested.startsWith('/delivery') : requested.startsWith('/admin'));
			navigate(sameArea ? requested : roleHome, { replace: true });
		} catch (error) {
			toast.error(error?.response?.data?.message || error?.message || 'Unable to sign in with admin credentials.');
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<motion.section
			initial={{ opacity: 0, y: 16 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
			className="mx-auto w-full max-w-md pb-16"
			aria-labelledby="admin-login-title"
		>
			<div className="premium-shell rounded-[28px] p-4 sm:p-5">
				<div className="rounded-[22px] border border-brand-200/30 bg-brand-900 px-5 py-6 text-brand-50">
					<p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-200">NutriGold Control</p>
					<h1 id="admin-login-title" className="mt-2 text-3xl font-semibold leading-tight">
						Admin Login
					</h1>
					<p className="mt-2 text-sm text-brand-100/90">Restricted access for admins, inventory managers and delivery staff.</p>
				</div>

				<form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4 rounded-[22px] bg-white/85 p-4 sm:p-5">
					<div className="space-y-1.5">
						<label htmlFor="admin-email" className="text-sm font-semibold text-brand-900">
							Admin Email
						</label>
						<input
							id="admin-email"
							name="email"
							type="email"
							autoComplete="username"
							value={form.email}
							onChange={handleChange}
							aria-invalid={Boolean(errors.email)}
							aria-describedby={errors.email ? 'admin-email-error' : undefined}
							className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm outline-none transition focus:border-brand-500"
							placeholder="admin@nutrigold.com"
						/>
						{errors.email ? (
							<p id="admin-email-error" className="text-xs font-medium text-rose-700">
								{errors.email}
							</p>
						) : null}
					</div>

					<div className="space-y-1.5">
						<label htmlFor="admin-password" className="text-sm font-semibold text-brand-900">
							Password
						</label>
						<PasswordInput
							id="admin-password"
							name="password"
							autoComplete="current-password"
							value={form.password}
							onChange={handleChange}
							aria-invalid={Boolean(errors.password)}
							aria-describedby={errors.password ? 'admin-password-error' : undefined}
							className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm outline-none transition focus:border-brand-500"
							placeholder="Enter secure password"
						/>
						{errors.password ? (
							<p id="admin-password-error" className="text-xs font-medium text-rose-700">
								{errors.password}
							</p>
						) : null}
					</div>

					<motion.button
						type="submit"
						disabled={isSubmitting}
						whileTap={{ scale: 0.98 }}
						className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
					>
						{isSubmitting ? 'Authenticating...' : 'Sign In to Admin'}
					</motion.button>
					<p className="text-center text-sm text-stone-500">
						<a href="/forgot-password" className="font-semibold text-brand-700 hover:text-brand-800">
							Forgot password?
						</a>
					</p>
				</form>
			</div>
		</motion.section>
	);
}

export default AdminLogin;
