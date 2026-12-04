import { useEffect, useRef, useState } from 'react';
import { Requests } from '../../api';
import { useAuthInfo } from '../../providers/AuthProvider';
import type { LocalVotes, VoteGroup } from '../../types';

/**
 * How app users in the viewer's state (Senate level) and House district voted
 * on one bill, as a Yes/No split bar per area. Fetches once, only when the card
 * is on-screen (`active`), and shows raw counts beside percentages so a small
 * sample can't pass for a mandate. Groups under the server's minimum size come
 * back suppressed so no individual's vote can be worked out.
 */
export const ConstituentVotes = ({ billId, active }: { billId: string; active: boolean }) => {
	const { user } = useAuthInfo();
	const [votes, setVotes] = useState<LocalVotes | null>(null);
	const fetchedRef = useRef(false);

	useEffect(() => {
		if (!active || !user?.id || fetchedRef.current) return;
		fetchedRef.current = true;
		Requests.getLocalVotes(billId)
			.then(setVotes)
			.catch((err) => console.error('Failed to load constituent votes:', err));
	}, [active, billId, user?.id]);

	// Signed out, still loading, or no resolved location: nothing to show.
	const rows = [votes?.state, votes?.district].filter((group): group is VoteGroup => Boolean(group));
	if (!votes || rows.length === 0) return null;

	return (
		<div className='constituent-votes'>
			<h5 className='constituent-votes-title'>How constituents voted</h5>
			{rows.map((group) => {
				const yesPct = group.suppressed ? 0 : (group.yes / group.total) * 100;
				return (
					<div
						className='constituent-row'
						key={group.label}>
						<span className='constituent-name'>{group.label}</span>
						{group.suppressed ? (
							<span className='constituent-none'>Not enough votes yet (shown at {votes.minGroupSize}+)</span>
						) : (
							<>
								<div
									className='constituent-bar'
									title={`${group.yes} Yes · ${group.no} No among Delegator users in ${group.label}`}>
									<div
										className='constituent-bar-yes'
										style={{ width: `${yesPct}%` }}
									/>
								</div>
								<span className='constituent-pcts'>
									<span className='pct-yes'>{Math.round(yesPct)}%</span>
									{' / '}
									<span className='pct-no'>{Math.round(100 - yesPct)}%</span>
									<span className='constituent-total'> ({group.total})</span>
								</span>
							</>
						)}
					</div>
				);
			})}
		</div>
	);
};
