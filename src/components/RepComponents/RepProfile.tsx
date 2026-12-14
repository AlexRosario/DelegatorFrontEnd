import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CongressMember } from '../../types';
import { useAlignment, alignmentColor } from '../../hooks/useAlignment';
import { RepDonors } from './RepDonors';
import { repRoleLine } from '../../utils/rep-utils';

/** The alignment bar and its one-line reading, shared by the card and the profile. */
export const AlignmentMeter = ({ score, comparedCount }: { score: number | null; comparedCount?: number }) =>
	score === null ? (
		<p className='rep-alignment_empty'>No shared roll-call votes with you yet.</p>
	) : (
		<div className='rep-alignment'>
			<div className='alignment-bar'>
				<div
					className='fill'
					style={{ width: `${score}%`, backgroundColor: alignmentColor(score) }}
				/>
			</div>
			<span>
				<b>{Math.round(score)}%</b> aligned with you
				{comparedCount !== undefined && ` across ${comparedCount} shared vote${comparedCount === 1 ? '' : 's'}`}
			</span>
		</div>
	);

/*
 * A member's full profile, in a modal: contact, how they line up with the reader,
 * and top campaign donors. Opened from a rep card's "Full profile" or a rep bubble.
 * Donors are fetched only when a profile opens.
 */
export const RepProfileModal = ({
	member,
	tenure,
	onClose,
}: {
	member: CongressMember;
	tenure?: ReactNode; // past reps: when they held the seat
	onClose: () => void;
}) => {
	const bioguideId = member.bioguideId ?? member.id;
	const chamber = member.area === 'US House' ? 'House' : 'Senate';
	const { score, comparedCount, missedCount, inferredScore, inferredCount } = useAlignment(bioguideId, chamber);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [onClose]);

	// Portaled to <body>, so a dimmed (past-rep) card or any transformed ancestor can't affect it.
	return createPortal(
		<div
			className='rep-modal-backdrop'
			onClick={onClose}>
			<div
				className='rep-modal rep-profile'
				role='dialog'
				aria-modal='true'
				aria-labelledby={`rep-profile-${bioguideId}`}
				onClick={(e) => e.stopPropagation()}>
				<button
					className='rep-modal-close'
					aria-label='Close'
					onClick={onClose}>
					×
				</button>

				<header className='rep-profile_head'>
					<img
						src={member.photoURL ?? member.depiction?.imageUrl ?? ''}
						alt=''
						className='rep-photo'
					/>
					<div>
						<h3
							id={`rep-profile-${bioguideId}`}
							className='font-face-Barlow'>
							{member.name.toUpperCase()}
						</h3>
						<p className='rep-card_role'>{repRoleLine(member)}</p>
						{tenure}
					</div>
				</header>

				<section className='rep-profile_section'>
					<h4>Contact</h4>
					<ul className='rep-profile_contact'>
						{member.phone && (
							<li>
								📞 <a href={`tel:${member.phone}`}>{member.phone}</a>
							</li>
						)}
						{member.url && (
							<li>
								🌐{' '}
								<a
									href={member.url}
									target='_blank'
									rel='noopener noreferrer'>
									Official website ↗
								</a>
							</li>
						)}
						<li>
							📜{' '}
							<a
								href={`https://bioguide.congress.gov/search/bio/${bioguideId}`}
								target='_blank'
								rel='noopener noreferrer'>
								Congressional biography ↗
							</a>
						</li>
					</ul>
				</section>

				<section className='rep-profile_section'>
					<h4>How they vote compared with you</h4>
					<AlignmentMeter
						score={score}
						comparedCount={comparedCount}
					/>
					{missedCount > 0 && (
						<p className='rep-profile_note'>
							Missed {missedCount} vote{missedCount === 1 ? '' : 's'} on bills you voted on. Missed votes don't count
							against the score.
						</p>
					)}
					<p className='rep-profile_note'>
						{inferredScore !== null
							? `On bills the ${chamber} passed or failed without recording individual votes: ${Math.round(inferredScore)}% aligned across ${inferredCount}. `
							: `No bills you voted on were passed or failed by the ${chamber} without a recorded vote. `}
						Those votes count as Yes from every member when the bill passed and No when it failed, so this is an
						estimate, kept apart from the score above.
					</p>
				</section>

				<section className='rep-profile_section'>
					<h4>Campaign money</h4>
					<RepDonors member={member} />
				</section>
			</div>
		</div>,
		document.body,
	);
};
