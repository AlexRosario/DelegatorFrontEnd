import type { AiChanges } from '../../types';

/**
 * "What changed in this version": the AI's comparison of the bill's latest text with the previous real
 * draft. Labeled as AI-written, like the plain-English summary, so it's never taken for an official record.
 * `votedAt` flags a version published after the reader's vote, the moment it's worth a second look.
 */
export const AiChangesView = ({ changes, votedAt }: { changes: AiChanges; votedAt?: Date | null }) => {
	const newSinceVote = !!(votedAt && changes.toDate && new Date(`${changes.toDate}T23:59:59`) > votedAt);
	const versions = `${changes.fromLabel} → ${changes.toLabel}`;

	if (changes.noChange) {
		return (
			<p className='ai-changes ai-changes--none'>
				The latest version ({changes.toLabel}) makes no changes in substance to the previous one ({changes.fromLabel}).
			</p>
		);
	}
	if (changes.changes.length === 0) return null;

	return (
		<section
			className='ai-changes'
			aria-label='What changed in this version'>
			<p className='ai-summary-label'>AI comparison of the bill text · check the full bill for exact wording</p>
			<h4>
				What changed in this version
				{newSinceVote && <span className='ai-changes_new'>New since you voted</span>}
			</h4>
			<p className='ai-changes_versions'>{versions}</p>
			<ul>
				{changes.changes.map((change) => (
					<li key={change}>{change}</li>
				))}
			</ul>
		</section>
	);
};
