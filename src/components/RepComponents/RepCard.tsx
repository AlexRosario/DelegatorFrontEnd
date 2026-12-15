import { useState } from 'react';
import type { ReactNode } from 'react';
import type { CongressMember } from '../../types';
import { useAlignment, alignmentRing } from '../../hooks/useAlignment';
import { RepProfileModal } from './RepProfile';
import { repRoleLine } from '../../utils/rep-utils';

// The essentials only; donors, the alignment details and the biography link live in the
// full profile (RepProfileModal). `tenure` marks a past rep: shown under the role, card dimmed.
export const RepCard = ({ member, tenure }: { member: CongressMember; tenure?: ReactNode }) => {
	const chamber = member.area === 'US House' ? 'House' : 'Senate';
	const { score, unanimousCounted, missedCounted, statedCounted } = useAlignment(member);
	// Say what's in the number, so a screenshot of it can't pass for recorded votes only.
	const includes = [
		statedCounted > 0 && 'includes stated positions',
		unanimousCounted > 0 && 'includes unanimous consent',
		missedCounted > 0 && 'counts missed votes',
	].filter(Boolean);
	const [profileOpen, setProfileOpen] = useState(false);

	return (
		<div className={`rep-card rep-card--${chamber.toLowerCase()}${tenure ? ' rep-card-past' : ''}`}>
			{/* Across the top, so a long name never squeezes the body beside the photo. */}
			<h3 className='rep-card_name font-face-Barlow'>{member.name.toUpperCase()}</h3>
			{/* The ring fills to the alignment score, like the rep bubbles on the bills pages. */}
			<div
				className='rep-ring rep-card_photo'
				style={{ background: alignmentRing(score) }}>
				<img
					src={member.photoURL ?? member.depiction?.imageUrl ?? ''}
					alt=''
				/>
			</div>
			<div className='rep-card_body'>
				<p className='rep-card_role'>{repRoleLine(member)}</p>
				{tenure}
				<p className='rep-card_alignment'>
					{score === null ? (
						'No shared votes with you yet'
					) : (
						<>
							<b>{Math.round(score)}%</b> aligned with you
							{includes.length > 0 && <span className='rep-card_includes'> · {includes.join(' · ')}</span>}
						</>
					)}
				</p>
				<div className='rep-card_actions'>
					{member.phone && <a href={`tel:${member.phone}`}>📞 Call</a>}
					{member.url && (
						<a
							href={member.url}
							target='_blank'
							rel='noopener noreferrer'>
							Website ↗
						</a>
					)}
					<button
						type='button'
						onClick={() => setProfileOpen(true)}>
						Full profile
					</button>
				</div>
			</div>
			{profileOpen && (
				<RepProfileModal
					member={member}
					tenure={tenure}
					onClose={() => setProfileOpen(false)}
				/>
			)}
		</div>
	);
};
