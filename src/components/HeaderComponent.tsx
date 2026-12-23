import { faHamburger, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import mainLogo from '../assets/main-logo.png';
import { useAuthInfo } from '../providers/AuthProvider';
import { useCallback, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { defaultUser } from '../providers/AuthProvider';
import { useEffect } from 'react';
import { Requests } from '../api';
import { useScreenInfo } from '../providers/ScreenProvider';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { TopicsDialog } from './TopicsDialog';
import { ThemePicker } from './ThemePicker';
import { HEADER_REPS_SLOT } from '../constants/layout';
import { clearLocalUserData } from '../theme';

const NAV_ITEMS = [
	{ label: 'Bills', screen: 'bills' },
	{ label: 'My Reps', screen: 'reps' },
];

export const Header = () => {
	const { user, setUser } = useAuthInfo();
	const { screenSelect, setScreenSelect } = useScreenInfo();
	const { pathname } = useLocation();
	const navigate = useNavigate();
	// menuOpen drives the mobile hamburger; settingsOpen the desktop Settings dropdown.
	const [menuOpen, setMenuOpen] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [scrolled, setScrolled] = useState(false);
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [topicsOpen, setTopicsOpen] = useState(false);
	const isSignedIn = Boolean(user.username);
	const headerRef = useRef<HTMLDivElement | null>(null);
	const settingsRef = useRef<HTMLDivElement | null>(null);

	// The Settings dropdown closes on a click or tap anywhere outside it (its own button included in
	// "inside", so that button still toggles), and on Escape.
	useEffect(() => {
		if (!settingsOpen) return;
		const onPointerDown = (e: PointerEvent) => {
			if (!settingsRef.current?.contains(e.target as Node)) setSettingsOpen(false);
		};
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSettingsOpen(false);
		document.addEventListener('pointerdown', onPointerDown);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('pointerdown', onPointerDown);
			document.removeEventListener('keydown', onKey);
		};
	}, [settingsOpen]);

	// Publish the header's height so things that stick under it (the bills filter rows) sit flush.
	useEffect(() => {
		const el = headerRef.current;
		if (!el) return;
		const publish = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`);
		publish();
		const observer = new ResizeObserver(publish);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const handleScroll = () => {
			setScrolled(window.scrollY > 50);
		};

		window.addEventListener('scroll', handleScroll);
		return () => window.removeEventListener('scroll', handleScroll);
	}, []);

	const logOut = async () => {
		setUser(defaultUser);
		clearLocalUserData();
		// The session lives in an httpOnly cookie — ask the server to clear it.
		await Requests.logout();
		window.location.href = '/';
	};

	// After deletion the server has already cleared the session cookie.
	const afterDelete = () => {
		setUser(defaultUser);
		clearLocalUserData();
		window.location.href = '/';
	};

	// Stable, so the dialog's load effect doesn't re-run on header re-renders.
	const closeTopics = useCallback(() => setTopicsOpen(false), []);

	const goTo = (screen: string) => {
		setScreenSelect(screen);
		setMenuOpen(false);
		setSettingsOpen(false);
		if (pathname !== '/bills') navigate('/bills');
	};

	const navLinks = NAV_ITEMS.map((item) => (
		<button
			key={item.screen}
			type='button'
			className={`header-nav-link ${pathname === '/bills' && screenSelect === item.screen ? 'active' : ''}`}
			aria-current={pathname === '/bills' && screenSelect === item.screen ? 'page' : undefined}
			onClick={() => goTo(item.screen)}>
			{item.label}
		</button>
	));

	const accountItems = (
		<>
			<span className='header-dropdown-user'>{user.username}</span>
			<ThemePicker />
			<button
				type='button'
				className='topics-link'
				onClick={() => {
					setSettingsOpen(false);
					setMenuOpen(false);
					setTopicsOpen(true);
				}}>
				Your topics
			</button>
			<button
				type='button'
				className='log-out'
				onClick={logOut}>
				Log Out
			</button>
			<button
				type='button'
				className='delete-account-link'
				onClick={() => {
					setSettingsOpen(false);
					setMenuOpen(false);
					setDeleteOpen(true);
				}}>
				Delete account
			</button>
			{/* Same links as the site footer, which long pages can push out of reach. */}
			<nav
				className='header-dropdown-legal'
				aria-label='Legal'>
				<Link
					to='/privacy'
					onClick={() => {
						setSettingsOpen(false);
						setMenuOpen(false);
					}}>
					Privacy
				</Link>
				<Link
					to='/terms'
					onClick={() => {
						setSettingsOpen(false);
						setMenuOpen(false);
					}}>
					Terms
				</Link>
				<a href='mailto:hello@delegatorus.org'>Contact</a>
			</nav>
		</>
	);

	return (
		<>
			<div
				ref={headerRef}
				className={`header-container ${scrolled ? 'scrolled' : ''}`}>
				<Link
					to='/'
					className='logo-wrapper'>
					<img
						src={mainLogo}
						alt='Delegator Logo'
						className='gator-logo'
					/>
				</Link>

				{isSignedIn && (
					<nav className='header-nav'>
						{navLinks}
						{/* Anchors the Settings menu directly under its button. */}
						<div
							ref={settingsRef}
							className='settings-anchor'>
							<button
								type='button'
								className={`header-nav-link ${settingsOpen ? 'active' : ''}`}
								aria-expanded={settingsOpen}
								onClick={() => setSettingsOpen(!settingsOpen)}>
								Settings
							</button>
							{settingsOpen && <div className='header-dropdown settings-dropdown'>{accountItems}</div>}
						</div>
					</nav>
				)}

				{/* RepStrip portals a compact copy of the rep bubbles here once the bills page scrolls. */}
				<div
					id={HEADER_REPS_SLOT}
					className='header-reps'
				/>

				<div className='header-user'>
					<div className='header-actions'>
						{/* The Feed moved from / to /feed when What's Moving became the home page. */}
						<Link
							to='/feed'
							className='live-feed-badge'>
							<span className='live-feed-dot' />
							<span className='live-feed-label'>Live feed</span>
						</Link>
						{!isSignedIn && pathname === '/bills' && (
							<Link
								to='/sign-in'
								className='header-sign-in'>
								Sign in
							</Link>
						)}
						{isSignedIn && (
							<button
								type='button'
								className='menu-burger'
								aria-label='Toggle navigation'
								aria-expanded={menuOpen}
								onClick={() => setMenuOpen(!menuOpen)}>
								<FontAwesomeIcon icon={menuOpen ? faXmark : faHamburger} />
							</button>
						)}
					</div>

					{isSignedIn && menuOpen && (
						<div className='header-dropdown mobile-menu'>
							{navLinks}
							<hr />
							{accountItems}
						</div>
					)}
				</div>
			</div>
			{topicsOpen && <TopicsDialog onClose={closeTopics} />}
			{deleteOpen && (
				<DeleteAccountDialog
					onClose={() => setDeleteOpen(false)}
					onDeleted={afterDelete}
				/>
			)}
		</>
	);
};
