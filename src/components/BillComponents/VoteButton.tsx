import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faThumbsUp, faThumbsDown } from '@fortawesome/free-solid-svg-icons';

type VoteButtonProps = {
	voteValue: string;
	onClick?: (voteValue: string) => void;
	/** Once the reader has voted: true on their choice, false on the other (dimmed); undefined before voting. */
	selected?: boolean;
};

export const VoteButton = ({ voteValue, onClick, selected }: VoteButtonProps) => {
	const color = voteValue == 'No' ? 'var(--danger-icon)' : 'var(--success-icon)';
	const state = selected === undefined ? '' : selected ? ' is-selected' : ' is-other';

	return (
		<div
			className={`vote-button-icon${state}`}
			role={onClick ? 'button' : undefined}
			aria-label={onClick ? `Vote ${voteValue}` : undefined}
			aria-pressed={onClick && selected !== undefined ? selected : undefined}
			title={selected === false ? `Change your vote to ${voteValue}` : undefined}
			onClick={onClick ? () => onClick(voteValue) : undefined}>
			<FontAwesomeIcon
				icon={voteValue === 'No' ? faThumbsDown : faThumbsUp}
				style={{ color: color, fontSize: '18px' }}
			/>
		</div>
	);
};
export default VoteButton;
