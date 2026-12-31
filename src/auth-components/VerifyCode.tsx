import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Requests } from '../api';
import type { User } from '../types';
import { RememberMe } from './RememberMe';

// Backend error codes from the signup-code endpoints, in plain words.
const CODE_ERRORS: Record<string, string> = {
	invalid_code: "That code isn't right.",
	too_many_attempts: 'Too many wrong codes. Send a new code to try again.',
	rate_limited: 'Too many tries from your network. Wait a few minutes and try again.',
	resend_too_soon: 'Wait a minute before sending another code.',
	too_many_resends: 'Too many codes sent. Go back and start again.',
	email_failed: "We couldn't send a new code. Try again in a moment.",
};
// These end the pending signup: the reader has to submit the form again.
const START_OVER: Record<string, string> = {
	expired: 'This sign-up expired. Please submit the form again.',
	account_exists: 'That email or username was just taken. Please submit the form again.',
};

const RESEND_COOLDOWN_S = 60;

/*
 * Step 2 of sign-up: the account only exists once the reader types the 6-digit
 * code we emailed. A mistyped address stops here instead of creating an account
 * nobody can verify.
 */
export const VerifyCode = ({
	pendingId,
	email,
	onVerified,
	onBack,
}: {
	pendingId: string;
	email: string;
	onVerified: (userInfo: User) => void;
	onBack: (reason?: string) => void; // back to the form, e.g. to fix the email; reason is shown there
}) => {
	const [code, setCode] = useState('');
	const [remember, setRemember] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_S);

	useEffect(() => {
		if (cooldown <= 0) return;
		const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
		return () => clearTimeout(t);
	}, [cooldown]);

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (code.length !== 6) return;
		setBusy(true);
		setError('');
		try {
			onVerified(await Requests.verifySignup(pendingId, code, remember));
		} catch (err) {
			const { message, attemptsLeft } = err as Error & { attemptsLeft?: number };
			if (START_OVER[message]) return onBack(START_OVER[message]);
			setError(
				`${CODE_ERRORS[message] ?? "We couldn't check that code. Try again."}${
					message === 'invalid_code' && attemptsLeft !== undefined
						? ` ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.`
						: ''
				}`,
			);
			setCode('');
			setBusy(false);
		}
	};

	const resend = async () => {
		setError('');
		try {
			await Requests.resendSignupCode(pendingId);
			setCooldown(RESEND_COOLDOWN_S);
			toast.success('A new code is on its way.');
		} catch (err) {
			const { message, retryAfter } = err as Error & { retryAfter?: number };
			if (START_OVER[message]) return onBack(START_OVER[message]);
			if (message === 'resend_too_soon' && retryAfter) return setCooldown(retryAfter);
			setError(CODE_ERRORS[message] ?? "We couldn't send a new code. Try again.");
		}
	};

	return (
		<form
			className='register-field verify-code'
			onSubmit={submit}>
			<p className='address-prompt'>
				We sent a 6-digit code to <b>{email}</b>. Enter it to finish creating your account. It expires in 15 minutes.
			</p>
			<div className='input-wrap'>
				<label htmlFor='signup-code'>Code</label>
				<input
					id='signup-code'
					className='verify-code_input'
					inputMode='numeric'
					autoComplete='one-time-code'
					pattern='[0-9]{6}'
					maxLength={6}
					placeholder='123456'
					value={code}
					autoFocus
					onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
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
				disabled={busy || code.length !== 6}>
				{busy ? 'Checking…' : 'Verify and create account'}
			</button>
			<div className='verify-code_links'>
				<button
					type='button'
					className='register-back'
					disabled={cooldown > 0}
					onClick={resend}>
					{cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
				</button>
				<button
					type='button'
					className='register-back'
					onClick={() => onBack()}>
					Wrong email? Go back
				</button>
			</div>
		</form>
	);
};
