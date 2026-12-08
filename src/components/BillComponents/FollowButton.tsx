import toast from 'react-hot-toast';
import { useAuthInfo } from '../../providers/AuthProvider';
import { useFollows } from '../../hooks/useFollows';

// Follow a bill: it ranks first in its stage on What's Moving ("Most pertinent").
// Only shown to signed-in readers; follows are private to them.
export const FollowButton = ({ billId }: { billId: string }) => {
	const { user } = useAuthInfo();
	const { isFollowing, toggle } = useFollows(user.username);
	if (!user.username) return null;

	const following = isFollowing(billId);
	return (
		<button
			type='button'
			className={`bill-follow-toggle${following ? ' is-following' : ''}`}
			aria-pressed={following}
			onClick={(e) => {
				e.stopPropagation(); // cards with onClick shouldn't also open
				toggle(billId).catch(() => toast.error("Couldn't update. Try again."));
			}}>
			{following ? '★ Following' : '☆ Follow'}
		</button>
	);
};
