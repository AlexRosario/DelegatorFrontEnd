import type { CongressMember } from '../types';

/** "Senator · NY · Democrat" or "Representative · NY-12 · Republican". */
export const repRoleLine = (member: CongressMember) => {
	const isHouse = member.area === 'US House';
	const place = isHouse && member.district ? `${member.state}-${member.district}` : member.state;
	return [isHouse ? 'Representative' : 'Senator', place, member.party].filter(Boolean).join(' · ');
};

/**
 * Was the member serving in this chamber in this year? 'unsure' for the year a mid-term entrant
 * joined or left (an even year; regular terms turn over on Jan 3 of odd years, so those are clear).
 * With no term data yet, assumes they were: unknown isn't a reason to leave a bill out.
 */
export const servedInYear = (
	member: Pick<CongressMember, 'chamberTerms' | 'currentMember'>,
	chamber: 'House' | 'Senate',
	year: number
): boolean | 'unsure' => {
	const spans = member.chamberTerms;
	if (!spans) return true;
	let unsure = false;
	for (const [i, span] of spans.entries()) {
		if (span.chamber !== chamber) continue;
		// A sitting member's latest span is open-ended, whatever its endYear says (appointees).
		const end = member.currentMember && i === spans.length - 1 ? null : span.endYear;
		if (year === span.startYear && span.startYear % 2 === 0) unsure = true;
		else if (end !== null && year === end && end % 2 === 0) unsure = true;
		else if (year >= span.startYear && (end === null || year < end)) return true;
	}
	return unsure ? 'unsure' : false;
};
