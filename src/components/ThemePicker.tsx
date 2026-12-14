import { useState } from 'react';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from '../theme';

const OPTIONS: [ThemeChoice, string][] = [
	['light', 'Light'],
	['dark', 'Dark'],
	['auto', 'Auto'],
];

// Settings → Theme. Auto follows the device's light/dark setting, including scheduled switches.
export const ThemePicker = () => {
	const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice);
	return (
		<div className='theme-picker'>
			<span className='theme-picker_label'>Theme</span>
			<div
				className='theme-picker_options'
				role='radiogroup'
				aria-label='Theme'>
				{OPTIONS.map(([value, label]) => (
					<button
						key={value}
						type='button'
						role='radio'
						aria-checked={choice === value}
						title={value === 'auto' ? "Match your device's light or dark setting" : undefined}
						className={choice === value ? 'is-active' : ''}
						onClick={() => {
							setThemeChoice(value);
							setChoice(value);
						}}>
						{label}
					</button>
				))}
			</div>
		</div>
	);
};
