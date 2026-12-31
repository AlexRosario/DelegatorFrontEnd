import type { Bill, CongressMember } from '../types';
import { billStillInCongress, chamberHasPassed } from './passage-utils';

type Chamber = 'House' | 'Senate';

/*
 * Which of the reader's members a message can still shape: those whose chamber has a vote ahead.
 * A message before the vote can move it; after, it can only answer it, which is worth doing but isn't
 * a to-do. congress.gov doesn't publish floor schedules, so "ahead" means "hasn't voted yet", not
 * "on the calendar".
 */
export const chambersAhead = (bill: Bill): Chamber[] => {
	// Law or failed: nothing left. On the President's desk: the President is the one to write to, not Congress.
	if (!billStillInCongress(bill.stage) || bill.stage === 'To President') return [];
	// A simple resolution (H.Res., S.Res.) is only ever voted on in its own chamber.
	const type = bill.type?.toUpperCase();
	if (type === 'HRES') return chamberHasPassed(bill.actions, 'House') ? [] : ['House'];
	if (type === 'SRES') return chamberHasPassed(bill.actions, 'Senate') ? [] : ['Senate'];
	if (bill.stage === 'Vetoed') return ['House', 'Senate']; // an override needs both
	const house = chamberHasPassed(bill.actions, 'House');
	const senate = chamberHasPassed(bill.actions, 'Senate');
	// Both passed but it hasn't gone to the President: the versions differ, and either chamber may vote again.
	if (house && senate) return ['House', 'Senate'];
	return [...(house ? [] : ['House' as const]), ...(senate ? [] : ['Senate' as const])];
};

const chamberOf = (member: CongressMember): Chamber =>
	member.chamber ?? (member.area === 'US House' ? 'House' : 'Senate');

/** On the President's desk: a message to the White House can still shape a signature or a veto. */
export const presidentAhead = (bill: Bill) => bill.stage === 'To President';

/** The reader's members whose chamber still has a vote ahead on this bill. */
export const practicalMembers = (bill: Bill, members: CongressMember[]) => {
	const ahead = chambersAhead(bill);
	return members.filter((member) => ahead.includes(chamberOf(member)));
};
