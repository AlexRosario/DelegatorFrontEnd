import { useEffect, useMemo, useRef, useState } from 'react';
import { Requests } from '../../api';
import type { Bill } from '../../types';
import { useAuthInfo } from '../../providers/AuthProvider';
import { useDisplayBills } from '../../providers/BillProvider';
import { useDisplayMember } from '../../providers/MemberProvider';
import { useFollows } from '../../hooks/useFollows';
import { useContacts, contactKey, PRESIDENT } from '../../hooks/useContacts';
import { practicalMembers, presidentAhead } from '../../utils/practical-reps';
import BillCard from './BillCard';

/*
 * Pending Actions: every bill the reader voted on, followed or messaged about, until they've
 * done everything they still can: vote, and message each of their members whose chamber still has a
 * vote ahead on it, or the President while it's on their desk (utils/practical-reps). Only verified readers
 * can vote or message.
 */
export const PendingActions = () => {
	const { user } = useAuthInfo();
	const { voteLog, votedBills } = useDisplayBills();
	const { houseReps, senators } = useDisplayMember();
	const { followed } = useFollows(user.username);
	const { contacted, loaded: contactsLoaded } = useContacts(user.username);
	const [fetched, setFetched] = useState<Record<string, Bill | null>>({});

	const members = useMemo(() => [...houseReps, ...senators], [houseReps, senators]);
	const voted = useMemo(() => new Set(voteLog.map((v) => v.billId)), [voteLog]);

	const candidateIds = useMemo(() => {
		const ids = new Set<string>([...voted, ...followed]);
		contacted.forEach((key) => ids.add(key.split('|')[0]));
		return [...ids];
	}, [voted, followed, contacted]);

	// Followed or messaged bills the reader never voted on aren't in votedBills; load those one by one.
	const known = useMemo(() => {
		const map: Record<string, Bill> = {};
		for (const bill of votedBills) map[bill.id] = bill;
		for (const [id, bill] of Object.entries(fetched)) if (bill) map[id] = bill;
		return map;
	}, [votedBills, fetched]);
	const missing = candidateIds.filter((id) => !known[id] && !(id in fetched));
	useEffect(() => {
		if (missing.length === 0) return;
		let cancelled = false;
		Promise.all(missing.map((id) => Requests.getBillById(id).then((bill) => [id, bill] as const))).then((pairs) => {
			if (!cancelled) setFetched((prev) => ({ ...prev, ...Object.fromEntries(pairs) }));
		});
		return () => {
			cancelled = true;
		};
		// missing changes identity every render; its contents are what matter.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [missing.join(',')]);

	const needs = (bill: Bill) => ({
		vote: !voted.has(bill.id),
		message:
			practicalMembers(bill, members).some((m) => !contacted.has(contactKey(bill.id, m.bioguideId))) ||
			(presidentAhead(bill) && !contacted.has(contactKey(bill.id, PRESIDENT))),
	});

	const ready = contactsLoaded && missing.length === 0;
	const bills = candidateIds.map((id) => known[id]).filter((b): b is Bill => Boolean(b));

	// A bill finished during this visit stays on screen, with nothing highlighted, until the reader leaves:
	// removing it the moment the last draft is copied would close the message window mid-send.
	const shown = useRef(new Set<string>());
	for (const bill of bills) {
		const n = needs(bill);
		if (n.vote || n.message) shown.current.add(bill.id);
	}
	const visible = bills.filter((bill) => shown.current.has(bill.id));

	if (!ready) return <p className='pending-actions_note'>Loading your pending actions…</p>;

	return (
		<div className='pending-actions'>
			<p className='pending-actions_note'>
				Bills you've voted on, followed or messaged about, until you've voted and messaged each of your members who
				still has a vote ahead on it, or the President while it's on their desk. What's left on each bill is
				highlighted. Once a bill becomes law or fails, only the vote is left.
			</p>
			{visible.length === 0 ? (
				<p className='pending-actions_note'>You're all caught up.</p>
			) : (
				<div className='bill-collection'>
					{visible.map((bill) => (
						<BillCard
							key={bill.id}
							bill={bill}
							needs={needs(bill)}
						/>
					))}
				</div>
			)}
		</div>
	);
};
