import { useEffect, useState } from 'react';

/** True once the page has scrolled at least `px` down. */
export function useScrollThreshold(px: number): boolean {
	const [past, setPast] = useState(false);

	useEffect(() => {
		const check = () => setPast(window.scrollY >= px);
		check();
		window.addEventListener('scroll', check, { passive: true });
		return () => window.removeEventListener('scroll', check);
	}, [px]);

	return past;
}
