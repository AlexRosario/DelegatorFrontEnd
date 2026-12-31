import { useEffect, useMemo, useState } from 'react';
import { Requests } from '../../api.tsx';
import { useDisplayMember } from '../../providers/MemberProvider.tsx';
import type { PastView } from '../../providers/MemberProvider.tsx';
import type { CongressMember } from '../../types.ts';
import { searchMembers } from '../../utils/rep-search.ts';
import { PillSelect } from '../PillSelect.tsx';
import { RepCard } from './RepCard.tsx';
import { PastReps } from './PastReps.tsx';
import { DistrictHistoryReps } from './DistrictHistoryReps.tsx';

const PAST_VIEW_TITLES: Record<Exclude<PastView, 'none'>, string> = {
	mine: 'My Past Reps',
	district: 'Past District Reps',
};

const CHAMBER_OPTIONS = [
	{ label: 'All Reps', value: '' },
	{ label: 'Senate', value: 'senate' },
	{ label: 'House', value: 'house' },
];

// The roster from /members carries chamber, not area; RepCard reads area.
const withArea = (member: CongressMember): CongressMember => ({
	...member,
	area: member.area ?? (member.chamber === 'Senate' ? 'US Senate' : 'US House'),
	field_offices: member.field_offices ?? [],
});

const inChamber = (member: CongressMember, chamber: string) =>
	!chamber || (chamber === 'house') === (member.area === 'US House');

export const RepSection = () => {
	const { senators, houseReps, chamber, setChamber, pastView, repQuery: query } = useDisplayMember();
	// The whole current Congress, fetched on the first search so the page doesn't pay for it otherwise.
	const [roster, setRoster] = useState<CongressMember[] | null>(null);
	const [rosterFailed, setRosterFailed] = useState(false);
	const searching = query.trim().length > 0;
	const needRoster = searching && !roster && !rosterFailed;

	useEffect(() => {
		if (!needRoster) return;
		const controller = new AbortController();
		Requests.getAllMembers(controller.signal)
			.then((members) => setRoster(members.map(withArea)))
			.catch((error) => {
				if (controller.signal.aborted) return;
				console.error('Rep search roster unavailable:', error);
				setRosterFailed(true);
			});
		return () => controller.abort();
	}, [needRoster]);

	const members = useMemo(() => {
		if (searching) return searchMembers(roster ?? [], query).filter((member) => inChamber(member, chamber));
		if (chamber === 'house') return houseReps;
		if (chamber === 'senate') return senators;
		return [...senators, ...houseReps];
	}, [searching, roster, query, chamber, senators, houseReps]);

	const searchNote = !searching
		? null
		: rosterFailed
			? 'Search is unavailable right now.'
			: !roster
				? 'Loading members of Congress…'
				: members.length === 0
					? 'No members of Congress match.'
					: `${members.length} member${members.length === 1 ? '' : 's'} of Congress`;

	return (
		<section className='rep-container'>
			<div className='rep-section'>
				{/* The heading and the chamber filter sit on one line; the search box is in the sidebar. */}
				<div className='repChamber'>
					<h2>119th Congress</h2>
					<PillSelect
						label='Chamber'
						className='pill-select--fit rep-chamber-select'
						value={chamber}
						options={CHAMBER_OPTIONS}
						onChange={setChamber}
					/>
					{searchNote && (
						<p
							className='rep-search_note'
							aria-live='polite'>
							{searchNote}
						</p>
					)}
				</div>

				<div className='reps'>
					{members.map((member: CongressMember) => (
						<RepCard
							member={member}
							key={member.id ?? member.bioguideId}
						/>
					))}
				</div>

				{/* Past reps are about the reader's own seats, so they step aside while searching all of Congress. */}
				{pastView !== 'none' && !searching && (
					<div className='past-section'>
						<h3 className='past-section-heading'>{PAST_VIEW_TITLES[pastView]}</h3>
						{pastView === 'mine' ? <PastReps chamber={chamber} /> : <DistrictHistoryReps chamber={chamber} />}
					</div>
				)}
			</div>
		</section>
	);
};
