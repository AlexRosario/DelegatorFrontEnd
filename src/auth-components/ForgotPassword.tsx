import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Requests } from '../api';
import { useAuthInfo } from '../providers/AuthProvider';
import { PasswordInput } from './PasswordInput';
import { RememberMe } from './RememberMe';

// Backend error codes from the password-reset endpoints, in plain words.
const RESET_ERRORS: Record<string, string> = {
	invalid_code: "That code isn't right, or it has expired. Check it, or send a new code.",
	too_many_attempts: 'Too many wrong codes. Send a new code to try again.',
	too_many_requests: 'Too many requests from your network. Wait a few minutes and try again.',
	rate_limited: 'Too many tries from your network. Wait a few minutes and try again.',
};

const RESEND_COOLDOWN_S = 60;

/*
 * Forgot password: email → 6-digit code + new password → signed in.
 * The first step never says whether the email has an account, so it can't be used to
 * find out who's signed up. The email also reminds them of their username.
 */
export const ForgotPassword = () => {
	const { setUser } = useAuthInfo();
	const navigate = useNavigate();
	const [step, setStep] = useState<'email' | 'reset'>('email');
	const [email, setEmail] = useState('');
	const [code, setCode] = useState('');
	const [password, setPassword] = useState('');
	const [confirm, setConfirm] = useState('');
	const [remember, setRemember] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [cooldown, setCooldown] = useState(0);

	useEffect(() => {
		if (cooldown <= 0) return;
		const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
		return () => clearTimeout(t);
	}, [cooldown]);

	const sendCode = async () => {
		setBusy(true);
		setError('');
		try {
			await Requests.forgotPassword(email.trim());
			setStep('reset');
			setCooldown(RESEND_COOLDOWN_S);
		} catch (err) {
			setError(RESET_ERRORS[(err as Error).message] ?? "We couldn't send a code. Try again.");
		}
		setBusy(false);
	};

	const reset = async (e: React.FormEvent) => {
		e.preventDefault();
		if (password !== confirm) return setError('Passwords do not match.');
		setBusy(true);
		setError('');
		try {
			const userInfo = await Requests.resetPassword(email.trim(), code, password, remember);
			// The session cookie was set by the reset call; every other session was signed out.
			localStorage.setItem('user', JSON.stringify(userInfo));
			setUser(userInfo);
			toast.success('Your password is changed.');
			navigate('/bills');
		} catch (err) {
			const message = (err as Error).message;
			setError(RESET_ERRORS[message] ?? message);
			if (message === 'invalid_code') setCode('');
			setBusy(false);
		}
	};

	return (
		<div className='register'>
			<div className='register-card'>
				<div className='register-head'>
					<h2>{step === 'email' ? 'Reset your password' : 'Check your email'}</h2>
					<Link
						to='/sign-in'
						className='register-back'>
						← Back to sign in
					</Link>
				</div>

				{step === 'email' ? (
					<form
						className='register-field'
						onSubmit={(e) => {
							e.preventDefault();
							sendCode();
						}}>
						<p className='address-prompt'>
							Enter the email you signed up with. We'll send a code to reset your password, along with your username.
						</p>
						<div className='input-wrap'>
							<label htmlFor='reset-email'>Email</label>
							<input
								id='reset-email'
								type='email'
								autoComplete='email'
								value={email}
								autoFocus
								onChange={(e) => setEmail(e.target.value)}
							/>
						</div>
						{error && (
							<p
								className='verify-code_error'
								role='alert'>
								{error}
							</p>
						)}
						<button
							type='submit'
							className='register-submit'
							disabled={busy || !email.includes('@')}>
							{busy ? 'Sending…' : 'Send code'}
						</button>
					</form>
				) : (
					<form
						className='register-field verify-code'
						onSubmit={reset}>
						<p className='address-prompt'>
							If <b>{email}</b> has an account, we sent it a 6-digit code. It expires in 15 minutes.
						</p>
						<div className='input-wrap'>
							<label htmlFor='reset-code'>Code</label>
							<input
								id='reset-code'
								className='verify-code_input'
								inputMode='numeric'
								autoComplete='one-time-code'
								maxLength={6}
								placeholder='123456'
								value={code}
								autoFocus
								onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
							/>
						</div>
						<div className='input-wrap'>
							<label htmlFor='reset-password'>New password</label>
							<PasswordInput
								id='reset-password'
								autoComplete='new-password'
								placeholder='8+ characters'
								value={password}
								onChange={(e) => setPassword(e.target.value)}
							/>
						</div>
						<div className='input-wrap'>
							<label htmlFor='reset-confirm'>Confirm new password</label>
							<PasswordInput
								id='reset-confirm'
								autoComplete='new-password'
								placeholder='Repeat it'
								value={confirm}
								onChange={(e) => setConfirm(e.target.value)}
							/>
						</div>
						<RememberMe
							checked={remember}
							onChange={setRemember}
						/>
						{error && (
							<p
								className='verify-code_error'
								role='alert'>
								{error}
							</p>
						)}
						<button
							type='submit'
							className='register-submit'
							disabled={busy || code.length !== 6 || password.length < 8 || confirm === ''}>
							{busy ? 'Saving…' : 'Reset password and sign in'}
						</button>
						<div className='verify-code_links'>
							<button
								type='button'
								className='register-back'
								disabled={busy || cooldown > 0}
								onClick={sendCode}>
								{cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
							</button>
							<button
								type='button'
								className='register-back'
								onClick={() => {
									setStep('email');
									setError('');
									setCode('');
								}}>
								Use a different email
							</button>
						</div>
					</form>
				)}
			</div>
		</div>
	);
};
