import type { Alignment, AlignmentEntry, AlignmentKind, StatedPosition } from '../../hooks/useAlignment';
import { setAlignmentPrefs, useAlignmentPrefs } from '../../hooks/useAlignmentPrefs';

const GROUP_LABEL: Record<AlignmentKind, string> = {
	recorded: 'Recorded votes',
	stated: 'Stated support (sponsor or cosponsor)',
	unanimous: "Unanimous consent (didn't object)",
	voice: 'Voice vote (no individual record)',
	unrecorded: 'Acted on without a recorded method',
	missed: 'Missed the vote',
	present: 'Voted Present',
	notServing: "Not in this chamber then, or the record can't tell",
	none: 'No vote in their chamber yet',
};
const GROUP_ORDER: AlignmentKind[] = [
	'recorded',
	'unanimous',
	'voice',
	'unrecorded',
	'missed',
	'present',
	'notServing',
	'none',
];

const billLabel = (entry: AlignmentEntry) =>
	entry.bill ? `${entry.bill.type.toUpperCase()} ${entry.bill.number}` : entry.billId;

const shortDate = (iso: string) =>
	new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		timeZone: 'UTC',
	});

/** "Cosponsored Mar 4, 2025", or the withdrawal, shown beside any kind of position. */
const statedNote = (stated: StatedPosition) =>
	stated.withdrawnDate
		? `Withdrew as cosponsor ${shortDate(stated.withdrawnDate)}`
		: `${stated.role === 'sponsor' ? 'Sponsored' : 'Cosponsored'} ${shortDate(stated.date)}`;

const theirSide = (entry: AlignmentEntry) => {
	const outcome = entry.position === 'Yea' ? 'passed' : 'failed';
	switch (entry.kind) {
		case 'recorded':
			return `Voted ${entry.position}`;
		case 'stated':
			return null; // the note says it
		case 'unanimous':
			return `Didn't object · ${outcome}`;
		case 'voice':
		case 'unrecorded':
			return `Chamber ${outcome}`;
		default:
			return null;
	}
};

/*
 * The reader's score settings, the all-votes total, and every bill behind them, grouped by
 * how the member's position is known. Shown in the full profile.
 */
export const AlignmentBreakdown = ({ alignment, chamber }: { alignment: Alignment; chamber: 'House' | 'Senate' }) => {
	const { countUnanimous, countMissed, countStated } = useAlignmentPrefs();
	const { totalScore, totalCount, entries } = alignment;

	const counted: Record<AlignmentKind, string> = {
		recorded: 'In the score',
		stated: countStated ? 'In the score' : 'Total only',
		unanimous: countUnanimous ? 'In the score' : 'Total only',
		voice: 'Total only',
		unrecorded: 'Total only',
		missed: countMissed ? 'In the score, as not matching' : 'Not counted',
		present: 'Not counted',
		notServing: 'Not counted',
		none: 'Not counted',
	};

	return (
		<>
			<div className='alignment-prefs'>
				<label>
					<input
						type='checkbox'
						checked={countUnanimous}
						onChange={(e) => setAlignmentPrefs({ countUnanimous: e.target.checked })}
					/>
					Count unanimous consent as Yes
				</label>
				<label>
					<input
						type='checkbox'
						checked={countMissed}
						onChange={(e) => setAlignmentPrefs({ countMissed: e.target.checked })}
					/>
					Count missed votes against them
				</label>
				<label>
					<input
						type='checkbox'
						checked={countStated}
						onChange={(e) => setAlignmentPrefs({ countStated: e.target.checked })}
					/>
					Count sponsoring or cosponsoring as Yes
				</label>
				<p className='rep-profile_note'>These settings apply to every rep's score and ring.</p>
			</div>

			<p className='rep-profile_note'>
				{totalScore !== null
					? `Total, counting every bill you voted on that the ${chamber} acted on: ${Math.round(totalScore)}% aligned across ${totalCount}. `
					: `No bills you voted on have been acted on by the ${chamber} yet. `}
				Voice votes and unrecorded actions have no individual record, so every member gets the chamber's outcome: Yes if
				it passed, No if it failed. That makes the total an estimate.
			</p>

			{GROUP_ORDER.map((kind) => {
				const group = entries.filter((entry) => entry.kind === kind);
				if (group.length === 0) return null;
				return (
					<details
						key={kind}
						className='alignment-group'
						open={kind === 'recorded'}>
						<summary>
							<span>
								{GROUP_LABEL[kind]} <b>{group.length}</b>
							</span>
							<span className='alignment-group_counted'>{counted[kind]}</span>
						</summary>
						<ul>
							{group.map((entry) => (
								<li key={entry.billId}>
									<span className='alignment-group_bill'>
										<b>{billLabel(entry)}</b> {entry.bill?.title}
									</span>
									<span className='alignment-group_votes'>
										You: {entry.userVote}
										{entry.stated && ` · ${statedNote(entry.stated)}`}
										{theirSide(entry) && ` · ${theirSide(entry)}`}
										{entry.matched !== null && (
											<span className={entry.matched ? 'match' : 'mismatch'}>{entry.matched ? ' ✓' : ' ✗'}</span>
										)}
									</span>
								</li>
							))}
						</ul>
					</details>
				);
			})}
		</>
	);
};
