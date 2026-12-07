import { Link } from 'react-router-dom';

/** Site-wide footer: legal pages and contact, on every route. */
export const SiteFooter = () => (
	<footer className='site-footer'>
		<span>© {new Date().getFullYear()} Delegator US</span>
		<nav aria-label='Legal'>
			<Link to='/privacy'>Privacy Policy</Link>
			<Link to='/terms'>Terms of Service</Link>
			<a href='mailto:hello@delegatorus.org'>Contact</a>
		</nav>
	</footer>
);
