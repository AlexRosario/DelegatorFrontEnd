import { useEffect, useRef } from 'react';

// Cloudflare Turnstile: a free, privacy-friendly bot check for signup.
// Renders nothing when VITE_TURNSTILE_SITE_KEY is unset (local dev, or before
// the widget is created in the Cloudflare dashboard); the backend likewise
// skips the check when its secret is unset.
const TURNSTILE_SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined;

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type Turnstile = {
	render: (
		el: HTMLElement,
		opts: {
			sitekey: string;
			callback: (token: string) => void;
			'expired-callback'?: () => void;
			'error-callback'?: () => void;
		}
	) => string;
	remove: (widgetId: string) => void;
	reset: (widgetId?: string) => void;
};

declare global {
	interface Window {
		turnstile?: Turnstile;
	}
}

let scriptPromise: Promise<void> | null = null;
const loadScript = () => {
	if (window.turnstile) return Promise.resolve();
	scriptPromise ??= new Promise<void>((resolve, reject) => {
		const script = document.createElement('script');
		script.src = SCRIPT_SRC;
		script.async = true;
		script.onload = () => resolve();
		script.onerror = () => {
			scriptPromise = null;
			reject(new Error('Turnstile failed to load'));
		};
		document.head.appendChild(script);
	});
	return scriptPromise;
};

/**
 * Calls onToken with a fresh token when the check passes, and with null when it
 * expires or errors. Bump `resetKey` to get a new token after a failed submit
 * (tokens are single-use).
 */
export const TurnstileWidget = ({ onToken, resetKey = 0 }: { onToken: (token: string | null) => void; resetKey?: number }) => {
	const containerRef = useRef<HTMLDivElement>(null);
	const onTokenRef = useRef(onToken);
	onTokenRef.current = onToken;

	useEffect(() => {
		if (!TURNSTILE_SITE_KEY) return;
		let widgetId: string | undefined;
		let cancelled = false;
		loadScript()
			.then(() => {
				if (cancelled || !containerRef.current || !window.turnstile) return;
				widgetId = window.turnstile.render(containerRef.current, {
					sitekey: TURNSTILE_SITE_KEY!,
					callback: (token) => onTokenRef.current(token),
					'expired-callback': () => onTokenRef.current(null),
					'error-callback': () => onTokenRef.current(null),
				});
			})
			.catch((err) => console.error(err));
		return () => {
			cancelled = true;
			if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
			onTokenRef.current(null);
		};
	}, [resetKey]);

	if (!TURNSTILE_SITE_KEY) return null;
	return <div className='turnstile-widget' ref={containerRef} />;
};
