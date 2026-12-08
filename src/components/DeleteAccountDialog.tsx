import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Requests } from '../api';

const DELETE_ERRORS: Record<string, string> = {
	invalid_password: "That password isn't right.",
	too_many_logins: 'Too many wrong passwords. Please wait 15 minutes and try again.',
	login_required: 'Your session has expired. Sign in again, then delete your account.',
};

/**
 * Password-confirmed, permanent account deletion. The server removes the user's
 * votes, comments, messages and rep history, then clears the session cookie.
 */
export const DeleteAccountDialog = ({ onClose, onDeleted }: { onClose: () => void; onDeleted: () => void }) => {
	const [password, setPassword] = useState('');
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState('');
	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		inputRef.current?.focus();
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && !deleting) onClose();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [deleting, onClose]);

	const handleDelete = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!password || deleting) return;
		setDeleting(true);
		setError('');
		try {
			await Requests.deleteAccount(password);
			toast.success('Your account and all its data have been deleted.');
			onDeleted();
		} catch (err) {
			const code = err instanceof Error ? err.message : '';
			setError(DELETE_ERRORS[code] ?? 'Something went wrong. Your account was not deleted.');
			setDeleting(false);
		}
	};

	return (
		<div
			className='modal-backdrop'
			onClick={() => !deleting && onClose()}>
			<form
				className='delete-account-dialog'
				role='dialog'
				aria-modal='true'
				aria-labelledby='delete-account-title'
				onClick={(e) => e.stopPropagation()}
				onSubmit={handleDelete}>
				<h3 id='delete-account-title'>Delete your account?</h3>
				<p>This permanently deletes:</p>
				<ul>
					<li>your account, email and address</li>
					<li>every vote you've cast</li>
					<li>every comment you've posted</li>
					<li>your messages to representatives</li>
					<li>your topics and the bills you follow</li>
				</ul>
				<p className='delete-account-warning'>This can't be undone.</p>

				<label htmlFor='delete-account-password'>Enter your password to confirm</label>
				<input
					id='delete-account-password'
					ref={inputRef}
					type='password'
					autoComplete='current-password'
					value={password}
					onChange={(e) => setPassword(e.target.value)}
				/>
				{error && <p className='delete-account-error'>{error}</p>}

				<div className='delete-account-actions'>
					<button
						type='button'
						className='delete-account-cancel'
						onClick={onClose}
						disabled={deleting}>
						Cancel
					</button>
					<button
						type='submit'
						className='delete-account-confirm'
						disabled={!password || deleting}>
						{deleting ? 'Deleting…' : 'Delete my account'}
					</button>
				</div>
			</form>
		</div>
	);
};
