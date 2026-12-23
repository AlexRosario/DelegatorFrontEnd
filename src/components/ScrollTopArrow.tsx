import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUp } from '@fortawesome/free-solid-svg-icons';
import { useScrollThreshold } from '../hooks/useScrollThreshold';

/** Fixed back-to-top arrow that fades in once the page has scrolled `after` pixels down. */
export const ScrollTopArrow = ({ after }: { after: number }) => {
	const isPastThreshold = useScrollThreshold(after);
	// Always mounted; the .in-view class fades it in/out (a conditional render would skip the opacity transition).
	return (
		<FontAwesomeIcon
			icon={faArrowUp}
			title='Back to top'
			className={`scroll-top-arrow ${isPastThreshold ? 'in-view' : ''}`}
			onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
		/>
	);
};
