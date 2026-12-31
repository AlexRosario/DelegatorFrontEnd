import { useEffect, useSyncExternalStore } from 'react';
import { Requests } from '../api';

/*
 * Which of the reader's members they've messaged about which bill, as "billId|bioguideId" keys.
 * Pending Actions reads it. Same shape as useFollows: one fetch per session, then local updates
 * as drafts are copied. Held in memory only; never written to the device (privacy plan).
 */
let contacted = new Set<string>();
let loadedFor: string | null = null;
let loaded = false; // false until the first fetch answers, so the list doesn't flash
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
	listeners.add(l);
	return () => listeners.delete(l);
};
const snapshot = () => contacted;

export const contactKey = (billId: string, bioguideId: string) => `${billId}|${bioguideId}`;

/** Stands in for a bioguide id when the reader wrote to the President (GET /me/contacts uses the same). */
export const PRESIDENT = 'president';

/** Called after the server records a message, so Pending Actions updates without a refetch. */
export const markContacted = (billId: string, bioguideId: string) => {
	const key = contactKey(billId, bioguideId);
	if (contacted.has(key)) return;
	contacted = new Set(contacted).add(key);
	emit();
};

const load = (username: string) => {
	if (loadedFor === username) return;
	loadedFor = username;
	loaded = false;
	Requests.getMyContacts()
		.then((rows) => {
			if (loadedFor !== username) return;
			contacted = new Set(rows.map((r) => contactKey(r.billId, r.bioguideId)));
		})
		.catch((err) => {
			console.error(err);
			loadedFor = null; // try again on the next mount
		})
		.finally(() => {
			loaded = true;
			contacted = new Set(contacted); // new identity so subscribers re-render and see `loaded`
			emit();
		});
};

export const useContacts = (username: string) => {
	const set = useSyncExternalStore(subscribe, snapshot);

	useEffect(() => {
		if (username) load(username);
		else if (loadedFor) {
			loadedFor = null;
			contacted = new Set();
			emit();
		}
	}, [username]);

	return {
		contacted: set,
		loaded,
		hasContacted: (billId: string, bioguideId: string) => set.has(contactKey(billId, bioguideId)),
	};
};
