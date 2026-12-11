import { useEffect, useSyncExternalStore } from 'react';
import { Requests } from '../api';

/*
 * The signed-in reader's followed bills, shared by every bill card on the page
 * without a provider: one fetch per session, then optimistic updates.
 * Spec: "Personal preferences" (Follow a bill).
 */
let followed = new Set<string>();
let loadedFor: string | null = null; // username the set was loaded for
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
	listeners.add(l);
	return () => listeners.delete(l);
};
const snapshot = () => followed;

const load = (username: string) => {
	if (loadedFor === username) return;
	loadedFor = username;
	Requests.getMyFollows()
		.then((ids) => {
			if (loadedFor !== username) return;
			followed = new Set(ids);
			emit();
		})
		.catch((err) => {
			console.error(err);
			loadedFor = null; // try again on the next mount
		});
};

export const useFollows = (username: string) => {
	const set = useSyncExternalStore(subscribe, snapshot);

	useEffect(() => {
		if (username) load(username);
		else if (loadedFor) {
			// Signed out: forget the previous reader's follows.
			loadedFor = null;
			followed = new Set();
			emit();
		}
	}, [username]);

	const toggle = async (billId: string) => {
		const next = !followed.has(billId);
		const update = (on: boolean) => {
			followed = new Set(followed);
			if (on) followed.add(billId);
			else followed.delete(billId);
			emit();
		};
		update(next);
		try {
			await Requests.setFollow(billId, next);
		} catch (err) {
			update(!next); // roll back
			throw err;
		}
	};

	return { followed: set, isFollowing: (billId: string) => set.has(billId), toggle };
};
