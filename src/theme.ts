/*
 * Color theme: Light, Dark, or Auto (match the device). The choice lives in localStorage
 * (not personal data); the resolved theme is <html data-theme="light|dark">, which index.css
 * keys the dark tokens on. index.html applies it before first paint so there's no flash;
 * keep that inline script's logic in step with resolve() below.
 */
import { ALIGNMENT_PREFS_KEY } from './hooks/useAlignmentPrefs';

export type ThemeChoice = 'light' | 'dark' | 'auto';

export const THEME_KEY = 'theme';

const deviceQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

export const getThemeChoice = (): ThemeChoice => {
	const stored = localStorage.getItem(THEME_KEY);
	return stored === 'light' || stored === 'dark' ? stored : 'auto';
};

const resolve = (choice: ThemeChoice) => (choice === 'auto' ? (deviceQuery().matches ? 'dark' : 'light') : choice);

const apply = () => {
	document.documentElement.dataset.theme = resolve(getThemeChoice());
};

export const setThemeChoice = (choice: ThemeChoice) => {
	if (choice === 'auto') localStorage.removeItem(THEME_KEY);
	else localStorage.setItem(THEME_KEY, choice);
	apply();
};

/** Call once at startup: applies the theme and follows the device while the choice is Auto. */
export const initTheme = () => {
	apply();
	deviceQuery().addEventListener('change', () => getThemeChoice() === 'auto' && apply());
};

// Display settings, not personal data, so they outlive sign-out.
const KEPT_KEYS = [THEME_KEY, ALIGNMENT_PREFS_KEY];

/** Signing out wipes the device's Delegator data, except display settings. */
export const clearLocalUserData = () => {
	const kept = KEPT_KEYS.map((key) => [key, localStorage.getItem(key)] as const);
	localStorage.clear();
	kept.forEach(([key, value]) => value !== null && localStorage.setItem(key, value));
};
