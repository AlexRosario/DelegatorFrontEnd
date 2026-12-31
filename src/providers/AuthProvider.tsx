import { useContext, createContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import toast from 'react-hot-toast';
import type { User } from '../types';
import { Requests } from '../api';
import { clearLocalUserData } from '../theme';

export type AuthContextType = {
	user: User;
	setUser: (user: User) => void;
};

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const defaultUser: User = {
	id: 0,
	username: '',
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
	const [user, setUser] = useState<User>(defaultUser);

	// Only while a stored sign-in is being confirmed; signed-out visitors never wait.
	const [checking, setChecking] = useState(() => Boolean(localStorage.getItem('user')));

	useEffect(() => {
		// Scrub storage written by older builds: JWTs and vote logs no longer
		// live client-side (cookie session + server-seeded votes).
		localStorage.removeItem('token');
		localStorage.removeItem('userLog');

		const userString = localStorage.getItem('user');
		if (!userString) return;
		let stored: User;
		try {
			const parsed = JSON.parse(userString);
			// Re-persist only the PII-free shape — older builds stored zipcode
			// and district here, which must not survive this load.
			stored = { id: parsed.id ?? 0, username: parsed.username ?? '' };
			if (parsed.emailVerified !== undefined) stored.emailVerified = parsed.emailVerified;
		} catch (e) {
			console.error('Invalid user JSON in localStorage', e);
			localStorage.removeItem('user');
			setChecking(false);
			return;
		}

		// The stored user outlives the session cookie, so ask the server before showing anything signed in:
		// nobody should look signed in without the access that goes with it.
		const controller = new AbortController();
		let cancelled = false; // unmounted (or StrictMode's rerun), as opposed to timed out
		// A slow server shouldn't hold the page blank; past this, trust the stored user and let the 401
		// handling on each request catch a dead session.
		const timer = setTimeout(() => controller.abort(), 4000);
		const finish = (next: User | null) => {
			if (cancelled) return;
			if (next) {
				localStorage.setItem('user', JSON.stringify(next));
				setUser(next);
			} else {
				clearLocalUserData();
				toast('You were signed out. Please sign in again.');
			}
			setChecking(false);
		};
		Requests.getSession(controller.signal)
			.then((fresh) => finish(fresh && { id: fresh.id, username: fresh.username, emailVerified: fresh.emailVerified }))
			// Offline or a server error isn't a sign-out.
			.catch(() => finish(stored))
			.finally(() => clearTimeout(timer));
		return () => {
			cancelled = true;
			clearTimeout(timer);
			controller.abort();
		};
	}, []);

	return <AuthContext.Provider value={{ user, setUser }}>{checking ? null : children}</AuthContext.Provider>;
};

export const useAuthInfo = () => {
	return useContext(AuthContext);
};
