import { useSyncExternalStore } from 'react';

/*
 * What the alignment score counts beyond recorded Yea/Nay votes. One global choice, so every
 * ring, card and bubble is computed the same way. A display setting (not a vote or an opinion),
 * so it can live in localStorage, and it survives sign-out (see clearLocalUserData).
 */
export type AlignmentPrefs = {
	/** A bill the chamber passed by unanimous consent counts as Yes from every member: any one of them could have objected. */
	countUnanimous: boolean;
	/** A missed vote ("Not Voting") counts as not matching you. Off by default: absence isn't disagreement. */
	countMissed: boolean;
	/** Sponsoring or cosponsoring a bill counts as Yes when there's no recorded vote. Off by default: it's a statement, not a vote. */
	countStated: boolean;
};

export const ALIGNMENT_PREFS_KEY = 'alignmentPrefs';
const DEFAULTS: AlignmentPrefs = { countUnanimous: true, countMissed: false, countStated: false };

const read = (): AlignmentPrefs => {
	try {
		return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(ALIGNMENT_PREFS_KEY) ?? '{}') };
	} catch {
		return DEFAULTS;
	}
};

// Cached so useSyncExternalStore gets a stable snapshot between changes.
let current = read();
const listeners = new Set<() => void>();

export const setAlignmentPrefs = (change: Partial<AlignmentPrefs>) => {
	current = { ...current, ...change };
	localStorage.setItem(ALIGNMENT_PREFS_KEY, JSON.stringify(current));
	listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

export const useAlignmentPrefs = (): AlignmentPrefs => useSyncExternalStore(subscribe, () => current);
