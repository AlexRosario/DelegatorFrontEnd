/*
 * "Keep me signed in": only the reader knows whether anyone else uses this device, so the choice is theirs.
 * Off (the default) the session ends when the browser closes, and within a day at most. On, it lasts while
 * they keep using it: 7 days idle, and they sign in again after 30 days regardless.
 */
export const RememberMe = ({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) => (
	<label className='remember-me'>
		<input
			type='checkbox'
			checked={checked}
			onChange={(e) => onChange(e.target.checked)}
		/>
		<span>
			Keep me signed in
			<small>Only on a device you don't share. Otherwise you're signed out when you close the browser.</small>
		</span>
	</label>
);
