import { useEffect, useState } from 'react';
import { Requests } from '../api';
import { useDisplayBills } from '../providers/BillProvider';
import { chamberPassage, chamberFailure, chamberDispositionDate } from '../utils/passage-utils';
import { servedInYear } from '../utils/rep-utils';
import { useAlignmentPrefs } from './useAlignmentPrefs';
import type { Bill, CongressMember, Cosponsorships, MemberVote } from '../types';

/**
 * One member-vote-log fetch per bioguideId per session — RepCard and RepStrip
 * both consume alignment, so they share the same in-flight/settled promise.
 */
const memberVotesCache = new Map<string, Promise<MemberVote[]>>();

const getMemberVotes = (bioguideId: string): Promise<MemberVote[]> => {
	let cached = memberVotesCache.get(bioguideId);
	if (!cached) {
		cached = Requests.getMemberVoteLog(bioguideId).then((votes) => votes ?? []);
		memberVotesCache.set(bioguideId, cached);
	}
	return cached;
};

const cosponsorshipsCache = new Map<string, Promise<Cosponsorships>>();

const getCosponsorships = (bioguideId: string): Promise<Cosponsorships> => {
	let cached = cosponsorshipsCache.get(bioguideId);
	if (!cached) {
		cached = Requests.getMemberCosponsorships(bioguideId);
		cosponsorshipsCache.set(bioguideId, cached);
	}
	return cached;
};

/** Drop a member's cached vote log — call after recording new votes for them
 *  so alignment recomputes from fresh data instead of the page-load snapshot. */
export const invalidateMemberVotes = (bioguideId: string) => {
	memberVotesCache.delete(bioguideId);
};

/**
 * Where the member stands on one bill the user voted on:
 *  - recorded   → a roll call recorded their Yea/Nay
 *  - unanimous  → the chamber acted by unanimous consent: no member objected
 *  - voice      → the chamber acted by voice vote: no individual record
 *  - unrecorded → the chamber acted, but the record names no method
 *  - missed     → a roll call happened and they didn't vote
 *  - present    → they voted "Present"
 *  - stated     → no recorded vote, but they sponsored or cosponsored it (stated support)
 *  - notServing → the chamber acted without a roll call when they weren't in it (or the record
 *                 can't tell), so the chamber's outcome isn't theirs
 *  - none       → their chamber hasn't voted on it
 */
export type AlignmentKind =
	'recorded' | 'stated' | 'unanimous' | 'voice' | 'unrecorded' | 'missed' | 'present' | 'notServing' | 'none';

export type AlignmentEntry = {
	billId: string;
	bill?: Bill;
	userVote: 'Yes' | 'No';
	kind: AlignmentKind;
	/** Recorded, or attributed from how the chamber disposed of the bill; null when there's no position. */
	position: 'Yea' | 'Nay' | null;
	/** null when there's no position to compare. */
	matched: boolean | null;
	/** Their sponsorship of the bill, on any kind of entry, so a vote that contradicts it shows. */
	stated?: StatedPosition;
};

export type StatedPosition = { role: 'sponsor' | 'cosponsor'; date: string; withdrawnDate: string | null };

export type Alignment = {
	/** 0–100 over recorded votes, plus unanimous consent and missed votes when the reader's
	 *  settings count them. null when there's nothing to compare yet. */
	score: number | null;
	comparedCount: number;
	matchedCount: number;
	missedCount: number;
	/** How many unanimous-consent / missed bills went into `score` (0 when the setting is off). */
	unanimousCounted: number;
	missedCounted: number;
	statedCounted: number;
	/** Recorded votes plus stated positions and positions attributed from unanimous consent,
	 *  voice votes and unrecorded actions (missed votes per the setting). An estimate. */
	totalScore: number | null;
	totalCount: number;
	entries: AlignmentEntry[];
};

/** Threshold color scale shared by the alignment bar and the rep-strip ring. */
export const alignmentColor = (score: number | null): string => {
	if (score === null) return '#bdbdbd'; // nothing to compare yet
	if (score >= 75) return '#4caf50';
	if (score >= 50) return '#ffeb3b';
	return '#f44336';
};

/** Ring around a rep's photo (bubbles, cards): fills clockwise to the score in its color; solid gray when there's no data. */
export const alignmentRing = (score: number | null): string =>
	score === null ? alignmentColor(null) : `conic-gradient(${alignmentColor(score)} ${score}%, var(--track) 0)`;

const EMPTY_ALIGNMENT: Alignment = {
	score: null,
	comparedCount: 0,
	matchedCount: 0,
	missedCount: 0,
	unanimousCounted: 0,
	missedCounted: 0,
	statedCounted: 0,
	totalScore: null,
	totalCount: 0,
	entries: [],
};

const agrees = (userVote: 'Yes' | 'No', position: 'Yea' | 'Nay') =>
	(userVote === 'Yes' && position === 'Yea') || (userVote === 'No' && position === 'Nay');

const percent = (matched: number, count: number) => (count === 0 ? null : (matched / count) * 100);

/**
 * How often this member's votes agree with the user's votes on the same bills.
 * `score` is null (not 0) when nothing overlaps — "no data" and "0% aligned" are
 * different states and must render differently.
 */
export function useAlignment(member: CongressMember): Alignment {
	const bioguideId = member.bioguideId ?? member.id;
	const chamber = member.area === 'US House' ? 'House' : 'Senate';
	// Keyed on the term data's content, not the member object: some callers build the object
	// on every render, and depending on it would recompute (and re-render) without end.
	const termsKey = JSON.stringify(member.chamberTerms ?? null);
	const currentMember = member.currentMember;
	const { voteLog, votedBills } = useDisplayBills();
	const { countUnanimous, countMissed, countStated } = useAlignmentPrefs();
	const [alignment, setAlignment] = useState<Alignment>(EMPTY_ALIGNMENT);

	useEffect(() => {
		if (!bioguideId || voteLog.length === 0) {
			setAlignment(EMPTY_ALIGNMENT);
			return;
		}

		const terms = { chamberTerms: JSON.parse(termsKey), currentMember };
		let active = true;
		Promise.all([getMemberVotes(bioguideId), getCosponsorships(bioguideId)])
			.then(([memberVotes, cosponsorships]) => {
				if (!active) return;

				const statedOn = (billId: string): StatedPosition | undefined => {
					const sponsored = cosponsorships.sponsored.find((s) => s.billId === billId);
					if (sponsored) return { role: 'sponsor', date: sponsored.date, withdrawnDate: null };
					const cosponsored = cosponsorships.cosponsored.find((c) => c.billId === billId);
					return cosponsored && { role: 'cosponsor', date: cosponsored.date, withdrawnDate: cosponsored.withdrawnDate };
				};

				const entries: AlignmentEntry[] = voteLog.map((userVote) => {
					const bill = votedBills.find((b) => b.id === userVote.billId);
					const stated = statedOn(userVote.billId);
					const base = { billId: userVote.billId, bill, userVote: userVote.vote, stated };
					const recorded = memberVotes.find((v) => v.billId === userVote.billId)?.vote;

					if (recorded === 'Yea' || recorded === 'Nay') {
						return { ...base, kind: 'recorded', position: recorded, matched: agrees(userVote.vote, recorded) };
					}
					if (recorded === 'Not Voting') return { ...base, kind: 'missed', position: null, matched: null };
					if (recorded === 'Present') return { ...base, kind: 'present', position: null, matched: null };

					// A stated position beats any chamber-wide outcome; a withdrawn cosponsorship states nothing.
					if (stated && !stated.withdrawnDate) {
						return { ...base, kind: 'stated', position: 'Yea', matched: agrees(userVote.vote, 'Yea') };
					}

					// No recorded position: attribute one from how the chamber disposed of the bill.
					// Its final word wins: passage trumps an earlier failed motion.
					if (bill) {
						const passed = chamberPassage(bill.actions, chamber);
						const failed = passed === null ? chamberFailure(bill.actions, chamber) : null;
						const method = passed ?? failed;
						if (method && method !== 'roll-call') {
							const date = chamberDispositionDate(bill.actions, chamber);
							if (date && servedInYear(terms, chamber, new Date(date).getUTCFullYear()) !== true) {
								return { ...base, kind: 'notServing', position: null, matched: null };
							}
							const position = passed ? 'Yea' : 'Nay';
							return { ...base, kind: method, position, matched: agrees(userVote.vote, position) };
						}
					}
					return { ...base, kind: 'none', position: null, matched: null };
				});

				const of = (kind: AlignmentKind) => entries.filter((entry) => entry.kind === kind);
				const hits = (list: AlignmentEntry[]) => list.filter((entry) => entry.matched).length;
				const recorded = of('recorded');
				const unanimous = of('unanimous');
				const missed = of('missed');
				const stated = of('stated');
				const attributed = [...stated, ...unanimous, ...of('voice'), ...of('unrecorded')];

				// A counted missed vote is a non-match, so it adds to the denominator only.
				const scored = [...recorded, ...(countStated ? stated : []), ...(countUnanimous ? unanimous : [])];
				const scoredCount = scored.length + (countMissed ? missed.length : 0);
				const totalCount = recorded.length + attributed.length + (countMissed ? missed.length : 0);

				setAlignment({
					score: percent(hits(scored), scoredCount),
					comparedCount: scoredCount,
					matchedCount: hits(scored),
					missedCount: missed.length,
					unanimousCounted: countUnanimous ? unanimous.length : 0,
					missedCounted: countMissed ? missed.length : 0,
					statedCounted: countStated ? stated.length : 0,
					totalScore: percent(hits(recorded) + hits(attributed), totalCount),
					totalCount,
					entries,
				});
			})
			.catch((err) => console.error('Failed to compute alignment:', err));

		return () => {
			active = false;
		};
	}, [termsKey, currentMember, bioguideId, voteLog, votedBills, chamber, countUnanimous, countMissed, countStated]);

	return alignment;
}
