import { useState } from 'react';
import type { ComponentProps } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';

// A password field with a show/hide toggle inside its right edge. Used on sign-in and sign-up.
export const PasswordInput = (props: Omit<ComponentProps<'input'>, 'type'>) => {
	const [shown, setShown] = useState(false);
	return (
		<div className='password-field'>
			<input
				{...props}
				type={shown ? 'text' : 'password'}
			/>
			<button
				type='button'
				className='password-field_toggle'
				aria-label={shown ? 'Hide password' : 'Show password'}
				aria-pressed={shown}
				onClick={() => setShown((s) => !s)}>
				<FontAwesomeIcon icon={shown ? faEyeSlash : faEye} />
			</button>
		</div>
	);
};
