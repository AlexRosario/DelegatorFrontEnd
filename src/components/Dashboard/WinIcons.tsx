/*
 * Hand-drawn-style line icons for the accomplishment cards. Drawn as strokes on a 64×64 grid with
 * slightly uneven lines, like a marker sketch, and stroked with the shared pastel gradient
 * (#dash-pastel, defined once by PastelGradient in Dashboard.tsx in the same 0–64 space). Each icon is
 * drawn twice through roughening filters (#dash-sketch, #dash-sketch-2): a wobbly main line and a
 * thin, offset overdraw, so it reads as drawn by hand rather than set in type.
 */

export type WinIconName = 'voted' | 'wrote' | 'commented' | 'wentYourWay';

const STROKE = {
	fill: 'none',
	stroke: 'url(#dash-pastel)',
	strokeWidth: 3.4,
	strokeLinecap: 'round',
	strokeLinejoin: 'round',
} as const;

/** A hand dropping a checked ballot into a slit; the ballot's bottom has already gone in. */
const Voted = () => (
	<>
		<path
			{...STROKE}
			d='M21.6 49 L21.2 18.6 Q31.8 17.6 42.8 18.2 L42.6 49'
		/>
		<path
			{...STROKE}
			d='M26.4 35.6 L30.6 40 L37.8 30.2'
		/>
		{/* the slit: a narrow opening, its top edge where the ballot disappears */}
		<path
			{...STROKE}
			d='M8.8 52 Q32 45.6 55.2 51.8 Q32 58.2 8.8 52 Z'
		/>
		{/* the hand, filled so its fingers cover the top of the ballot */}
		<path
			{...STROKE}
			fill='var(--surface)'
			d='M44.6 -2 C41.8 4.4 37.6 9.4 33.2 12.6 C29.2 15.4 27.2 19.2 28.6 22.4 C29.8 25 32.8 24.6 34.2 22.4 L35.6 20.4 C35.8 24.4 38.8 26.2 41.2 24.4 C42.8 23.2 43 20.8 42.8 19.2 C45.2 21.2 48.6 20.2 49.4 17.4 C50.8 13.4 54.6 9.4 59.4 2.8'
		/>
	</>
);

/** A paper plane, a short dashed trail behind it, flying toward the outline of a person. */
const Wrote = () => (
	<>
		<path
			{...STROKE}
			strokeDasharray='3 3.4'
			d='M2.4 58 C3.6 50.4 6.4 43.6 10.6 38.6'
		/>
		<path
			{...STROKE}
			d='M4.6 22.4 L29.4 26.2 L11.8 40.4 L13.6 30.6 Z'
		/>
		<path
			{...STROKE}
			d='M13.6 30.6 L29.4 26.2'
		/>
		{/* the person: head and shoulders */}
		<path
			{...STROKE}
			d='M46.4 14.2 C51.6 14 54 18.2 53.8 22.2 C53.6 26.6 50.4 29.6 46.4 29.4 C42.4 29.2 39.4 26.2 39.6 21.8 C39.8 17.6 42.4 14.4 46.4 14.2 Z'
		/>
		<path
			{...STROKE}
			d='M32.6 55.4 C32.2 44 37.6 35.6 46.6 35.4 C55.6 35.4 60.6 43.4 60.4 55.6'
		/>
	</>
);

/** Two speech bubbles: a conversation. The front one is filled so the back one tucks behind it. */
const Commented = () => (
	<>
		<path
			{...STROKE}
			d='M11.2 10.6 Q27.8 8.9 40.6 10.4 Q44.9 11 44.6 15.6 L44.1 26.8 Q43.7 31.1 39.4 31.4 L23.1 32.1 L14.8 39.4 L16.1 32.3 L12.1 31.9 Q7.9 31.4 8.1 27.1 L8.6 14.8 Q8.9 10.9 11.2 10.6 Z'
		/>
		<path
			{...STROKE}
			fill='var(--surface)'
			d='M27.4 27.8 Q42.6 26.4 52.9 28.1 Q57.1 28.8 56.6 33.4 L56.1 43.6 Q55.8 47.6 51.6 47.9 L49.1 48.1 L50.4 55.6 L42.1 48.4 L31.1 48.9 Q26.6 49.1 26.4 44.8 L25.9 32.6 Q25.9 28.1 27.4 27.8 Z'
		/>
		<path
			{...STROKE}
			d='M32.6 35.4 Q41.4 34.6 50.1 35.2'
		/>
		<path
			{...STROKE}
			d='M32.9 41.3 Q38.6 40.7 44.4 41.1'
		/>
	</>
);

/** A finish flag with a check on it: the bill finished, and finished your way. */
const WentYourWay = () => (
	<>
		<path
			{...STROKE}
			d='M15.6 58.4 L17.9 7.4'
		/>
		<path
			{...STROKE}
			d='M17.7 10.2 Q29.4 5.1 37.6 10.6 Q46.2 16.1 55.6 10.9 L53.4 33.8 Q44.1 38.9 35.9 33.2 Q27.9 28.1 16.9 32.9'
		/>
		<path
			{...STROKE}
			d='M28.1 21.4 L33.1 26.6 L43.4 15.9'
		/>
	</>
);

const ICONS: Record<WinIconName, () => React.JSX.Element> = {
	voted: Voted,
	wrote: Wrote,
	commented: Commented,
	wentYourWay: WentYourWay,
};

export const WinIcon = ({ name, className }: { name: WinIconName; className?: string }) => {
	const Icon = ICONS[name];
	return (
		<svg
			className={className}
			viewBox='0 0 64 64'
			aria-hidden='true'
			focusable='false'>
			{/* A thin, offset second pass under the main line: the overdraw of a quick sketch. */}
			<g
				className='win-icon_overdraw'
				transform='translate(1.1 0.8)'
				filter='url(#dash-sketch-2)'>
				<Icon />
			</g>
			<g filter='url(#dash-sketch)'>
				<Icon />
			</g>
		</svg>
	);
};
