import type { Bill } from '../../types';

const TYPE_LABELS: Record<string, string> = {
	hr: 'H.R.',
	s: 'S.',
	hres: 'H.Res.',
	sres: 'S.Res.',
	hjres: 'H.J.Res.',
	sjres: 'S.J.Res.',
	hconres: 'H.Con.Res.',
	sconres: 'S.Con.Res.',
};

/** "H.R. 2140" from a bill's type and number. */
export const billLabel = (bill: Pick<Bill, 'type' | 'number'>) =>
	`${TYPE_LABELS[bill.type?.toLowerCase()] ?? bill.type?.toUpperCase()} ${bill.number}`;

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

// Action dates are plain days ("2026-12-14"). Read them as local calendar days; new Date("2026-12-14")
// is UTC midnight, the evening before in the US.
export const localDay = (day: string | Date): Date => {
	if (day instanceof Date) return day;
	const [y, m, d] = day.slice(0, 10).split('-').map(Number);
	return new Date(y, m - 1, d);
};

export const formatDay = (day: string | Date) => shortDate.format(localDay(day));

export const daysSince = (day: string | Date) => (Date.now() - localDay(day).getTime()) / 86_400_000;

export const greeting = (now = new Date()) => {
	const hour = now.getHours();
	if (hour < 12) return 'Good morning';
	if (hour < 18) return 'Good afternoon';
	return 'Good evening';
};
