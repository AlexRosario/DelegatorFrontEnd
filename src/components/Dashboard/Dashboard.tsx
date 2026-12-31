import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import toast from 'react-hot-toast';
import { Header } from '../HeaderComponent';
import { useAuthInfo } from '../../providers/AuthProvider';
import { BillProvider, useDisplayBills } from '../../providers/BillProvider';
import { MemberProvider, useDisplayMember } from '../../providers/MemberProvider';
import { CardConflict, Requests } from '../../api';
import { useAlignment, alignmentRing } from '../../hooks/useAlignment';
import type { AlignmentEntry } from '../../hooks/useAlignment';
import { billStillInCongress } from '../../utils/passage-utils';
import { practicalMembers, presidentAhead } from '../../utils/practical-reps';
import { contactKey, PRESIDENT, useContacts } from '../../hooks/useContacts';
import { repRoleLine } from '../../utils/rep-utils';
import { RepProfileModal } from '../RepComponents/RepProfile';
import { SelectedBill, WhatsMoving, WhatsMovingList } from '../WhatsMoving/WhatsMoving';
import { TOPICS_SAVED_EVENT } from '../TopicsDialog';
import { billLabel, daysSince, formatDay, greeting, localDay } from './dashboard-utils';
import { drawDashboardImage } from './share-image';
import { SharePreview } from './SharePreview';
import { ScrollTopArrow } from '../ScrollTopArrow';
import { isNamingBill } from '../../utils/bill-relevance';
import { WinIcon } from './WinIcons';
import type { WinIconName } from './WinIcons';
import type { Bill, CongressMember, DashboardCard, Vote } from '../../types';

/*
 * The signed-in home page: a greeting, the reader's reps, their cards, then What's Moving.
 * Spec: the dashboard mockup (claude.ai/artifact/52GtLz41zvTWM1n4UkwAam).
 *
 * Everything here is computed from data the app already loads. Votes stay in memory, as
 * everywhere else. Cards on a subject the reader typed ("artificial intelligence") live on the server
 * (/me/cards) and count bills that moved since the card was last opened; the add button stays hidden
 * until the backend serves /me/cards. The other cards count the bills they hold.
 */

/** `/`: the dashboard when signed in, What's Moving otherwise. */
export const HomeRoute = () => {
	const { user } = useAuthInfo();
	return (
		<>
			{user.username ? <Dashboard /> : <WhatsMoving />}
			{/* The home page is shorter than the bill feed, so the arrow shows up sooner. */}
			<ScrollTopArrow after={600} />
		</>
	);
};

export const Dashboard = () => (
	<div className='feed-page'>
		<Header />
		<BillProvider>
			<MemberProvider>
				<DashboardBody />
			</MemberProvider>
		</BillProvider>
	</div>
);

const WEEK_DAYS = 7;

/** How one of the reader's reps voted on a bill, for the record rows. */
type RepPosition = { id: string; name: string; label: string; matched: boolean | null };

/** One step in a bill's history as the reader lived it: the bill's actions and their own votes. */
type HistoryEvent = { key: string; date: string; text: string; mine: boolean };

type CardRow = {
	bill: Bill;
	yours?: string;
	reps?: RepPosition[];
	/** "First vote" or "Changed vote", on the bills-you-voted-on card. */
	tag?: string;
	/** What's left to do on the bill, until done; its card pulses them when opened (In progress). */
	todos?: string[];
	history?: HistoryEvent[];
};

/*
 * The bill's actions (congress.gov lists many twice, once per source system) with the reader's own
 * votes slotted in by day. The vote row keeps only the first vote and the latest change, so a changed
 * vote says when it started, not what it started as.
 */
const voteHistory = (bill: Bill, vote: Vote): HistoryEvent[] => {
	const seen = new Set<string>();
	const actions: HistoryEvent[] = [];
	for (const a of bill.actions ?? []) {
		const key = `${a.actionDate}|${a.text}`;
		if (seen.has(key)) continue;
		seen.add(key);
		actions.push({ key, date: a.actionDate, text: a.text, mine: false });
	}
	const mine: HistoryEvent[] = [];
	const first = vote.firstVotedAt ?? new Date(vote.date).toISOString();
	mine.push({
		key: 'first',
		date: first,
		text: vote.revisedAt ? 'You first voted on it' : `You voted ${vote.vote}`,
		mine: true,
	});
	if (vote.revisedAt) {
		mine.push({ key: 'changed', date: vote.revisedAt, text: `You changed your vote to ${vote.vote}`, mine: true });
	}
	// By calendar day; on the same day the bill's action comes first, since that's what you reacted to.
	const day = (e: HistoryEvent) => localDay(e.date).getTime();
	return [...actions, ...mine].sort((a, b) => day(a) - day(b) || Number(a.mine) - Number(b.mine));
};

// What a rep did on a bill, in words, for every kind of alignment entry.
const positionLabel = (entry: AlignmentEntry): string => {
	switch (entry.kind) {
		case 'recorded':
			return entry.position === 'Yea' ? 'Voted yes' : entry.position === 'Nay' ? 'Voted no' : 'Voted';
		case 'unanimous':
			return 'Passed by unanimous consent';
		case 'voice':
			return 'Voice vote, no names recorded';
		case 'present':
			return 'Voted present';
		case 'missed':
			return "Didn't vote";
		case 'notServing':
			return 'Not in office then';
		case 'stated':
			return entry.stated?.role === 'sponsor' ? 'Sponsored it, no floor vote' : 'Cosponsored it, no floor vote';
		default:
			return 'No recorded vote';
	}
};

// Share images speak as the reader: "bills I voted on", "times my reps voted my way".
const firstPerson = (text: string) =>
	text
		.replace(/\bYou\b/g, 'I')
		.replace(/\byou\b/g, 'I')
		.replace(/\bYour\b/g, 'My')
		.replace(/\byour\b/g, 'my')
		.replace(/\bneed I\b/g, 'need me');

const repShortName = (member: CongressMember) =>
	`${member.area === 'US House' ? 'Rep.' : 'Sen.'} ${member.lastName || member.name}`;

type Card = {
	id: string;
	type: string;
	label: string;
	count: number | null; // null while loading
	countLabel: string;
	note: string;
	dark?: boolean;
	/** The past week's wins: count first, no type line. */
	win?: boolean;
	/** What came of it, when something did ("2 moved since you voted"). Motivation, not a score. */
	result?: string;
	/** An accomplishment's hand-drawn icon (WinIcons.tsx), stroked with the selected-card pastels. */
	icon?: WinIconName;
	/** An accomplishment's name on the front of its card when it has no icon yet ("Bills you voted on"). */
	front?: string;
	rows?: CardRow[];
	/** In progress: your bills with nothing to do right now, folded under one line below the rest. */
	waiting?: CardRow[];
	empty: string;
	/** Set on cards the reader added, so the open panel can offer "Remove card". */
	subjectCardId?: number;
	/** Set on topic cards, so opening one marks it seen. */
	topic?: string;
};

type GroupId = 'suggested' | 'progress' | 'concluded';
/** A card in "where you can take action" and what it holds. */
type CardGroup = {
	id: GroupId;
	card: Card;
	/** The square cards it holds; empty when it opens straight to `list`. */
	cards: Card[];
	list?: Card;
};

const GROUP_ICON: Record<GroupId, WinIconName> = {
	suggested: 'suggested',
	progress: 'inProgress',
	concluded: 'concluded',
};

const GROUP_NOTE: Record<GroupId, string> = {
	suggested: "From your topics and the subjects you add. Subject cards count what's new since you looked.",
	progress: 'Bills you follow or voted on that are still in Congress. What needs you comes first.',
	concluded: 'How the bills you voted on turned out.',
};

const byLatestAction = (a: Bill, b: Bill) => b.latestAction.actionDate.localeCompare(a.latestAction.actionDate);

/** Bills the reader follows. */
const useFollowedBills = () => {
	const [bills, setBills] = useState<Bill[] | null>(null);
	useEffect(() => {
		let active = true;
		Requests.getMyFollows()
			.then((ids) => Promise.all(ids.map((id) => Requests.getBillById(id))))
			.then((found) => active && setBills(found.filter(Boolean)))
			.catch((err) => {
				console.error(err);
				if (active) setBills([]);
			});
		return () => {
			active = false;
		};
	}, []);
	return bills;
};

/** When a card was last opened; its number counts the bills it shows that moved after that. */
type Seen = { lastSeenAt: string | null };

/** The bill moved after the card was last opened (every bill, if it never was). */
const isUnseen = (bill: Bill, seenAt: string | null | undefined) =>
	!seenAt || new Date(bill.latestAction.actionDate) > new Date(seenAt);

type TopicBills = Seen & { topic: string; bills: Bill[]; total: number };

/** Pending bills in each of the reader's topics (Settings → Your topics), most recently moved first. */
const useTopicBills = (congress: number | string) => {
	const [topics, setTopics] = useState<TopicBills[] | null>(null);
	const [reloadKey, setReloadKey] = useState(0);

	useEffect(() => {
		const reload = () => setReloadKey((k) => k + 1);
		window.addEventListener(TOPICS_SAVED_EVENT, reload);
		return () => window.removeEventListener(TOPICS_SAVED_EVENT, reload);
	}, []);

	useEffect(() => {
		let active = true;
		Requests.getMyTopicsSeen()
			.then(({ topics: names, lastSeen }) =>
				Promise.all(
					names.map(async (topic) => {
						const page = await Requests.getBillsFromDb({
							congress,
							offset: 0,
							limit: 20,
							query: { pending: true },
							sort: 'updated',
							policyArea: topic,
						});
						const bills: Bill[] = page.bills ?? [];
						return { topic, bills, total: page.total ?? bills.length, lastSeenAt: lastSeen?.[topic] ?? null };
					}),
				),
			)
			.then((found) => active && setTopics(found))
			.catch((err) => {
				console.error(err);
				if (active) setTopics([]);
			});
		return () => {
			active = false;
		};
	}, [congress, reloadKey]);

	// Opening a topic's card clears its count. Until the backend stores it, that lasts until a reload.
	const markSeen = (topic: string) => {
		const now = new Date().toISOString();
		setTopics((prev) => (prev ?? []).map((t) => (t.topic === topic ? { ...t, lastSeenAt: now } : t)));
		Requests.markTopicSeen(topic).catch(console.error);
	};

	return { topics, markSeen };
};

type SubjectCardBills = DashboardCard & { bills: Bill[] };

/** The reader's own subject cards and their pending bills. `cards` is null while loading or when the backend has no /me/cards yet. */
const useSubjectCards = (congress: number | string) => {
	const [cards, setCards] = useState<SubjectCardBills[] | null>(null);
	const [available, setAvailable] = useState(false);

	const withBills = useCallback(
		async (card: DashboardCard): Promise<SubjectCardBills> => {
			const page = await Requests.getBillsFromDb({
				congress,
				offset: 0,
				limit: 20,
				query: { pending: true },
				sort: 'updated',
				subject: card.query,
			});
			return { ...card, bills: (page.bills ?? []) as Bill[] };
		},
		[congress],
	);

	useEffect(() => {
		let active = true;
		Requests.getMyCards()
			.then(async (saved) => {
				if (!active) return;
				setAvailable(saved !== null);
				const found = await Promise.all((saved ?? []).filter((c) => c.kind === 'subject').map(withBills));
				if (active) setCards(found);
			})
			.catch((err) => {
				console.error(err);
				if (active) setCards([]);
			});
		return () => {
			active = false;
		};
	}, [withBills]);

	const add = async (query: string) => {
		const card = await Requests.addMyCard({ kind: 'subject', query, label: query });
		const full = await withBills(card);
		setCards((prev) => [...(prev ?? []), full]);
		return full;
	};

	const remove = async (id: number) => {
		await Requests.deleteMyCard(id);
		setCards((prev) => (prev ?? []).filter((c) => c.id !== id));
	};

	// Opening a card clears its "new" count, here and on the server.
	const markSeen = (id: number) => {
		const now = new Date().toISOString();
		setCards((prev) => (prev ?? []).map((c) => (c.id === id ? { ...c, newCount: 0, lastSeenAt: now } : c)));
		Requests.markCardSeen(id).catch(console.error);
	};

	return { cards, available, add, remove, markSeen };
};

/** The small "+" in the cards header and its one-line form. */
const AddCard = ({ onAdd }: { onAdd: (query: string) => Promise<unknown> }) => {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const [saving, setSaving] = useState(false);
	const trimmed = query.trim();

	const submit = async (e: FormEvent) => {
		e.preventDefault();
		if (trimmed.length < 2 || saving) return;
		setSaving(true);
		try {
			await onAdd(trimmed);
			setQuery('');
			setOpen(false);
		} catch (err) {
			console.error(err);
			toast.error("Couldn't add that card. Try again.");
		} finally {
			setSaving(false);
		}
	};

	if (!open) {
		return (
			<button
				type='button'
				className='dash-add'
				aria-label='Add a card'
				title='Add a card on any subject'
				onClick={() => setOpen(true)}>
				<FontAwesomeIcon icon={faPlus} />
			</button>
		);
	}
	return (
		<form
			className='dash-add-form'
			onSubmit={submit}>
			<label htmlFor='dash-add-input'>Follow a subject</label>
			<input
				id='dash-add-input'
				type='text'
				autoFocus
				maxLength={60}
				placeholder='e.g. artificial intelligence'
				value={query}
				onChange={(e) => setQuery(e.target.value)}
				onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
			/>
			<button
				type='submit'
				className='dash-add dash-add--filled'
				aria-label={saving ? 'Adding card' : 'Add card'}
				title='Add card'
				disabled={trimmed.length < 2 || saving}>
				<FontAwesomeIcon icon={faPlus} />
			</button>
			<button
				type='button'
				className='dash-add'
				aria-label='Cancel'
				title='Cancel'
				onClick={() => setOpen(false)}>
				<FontAwesomeIcon icon={faXmark} />
			</button>
		</form>
	);
};

/** Bills by id, for ids the page doesn't already hold (bills you messaged about but didn't vote on or follow). */
const useBillsById = (ids: string[], known: Bill[]) => {
	const [fetched, setFetched] = useState<Record<string, Bill>>({});
	const missing = useMemo(
		() => ids.filter((id) => !known.some((b) => b.id === id) && !(id in fetched)),
		[ids, known, fetched],
	);
	useEffect(() => {
		if (missing.length === 0) return;
		let active = true;
		Promise.all(missing.map((id) => Requests.getBillById(id))).then((found: (Bill | null)[]) => {
			if (!active) return;
			setFetched((prev) => {
				const next = { ...prev };
				found.forEach((bill, i) => {
					if (bill) next[missing[i]] = bill;
				});
				return next;
			});
		});
		return () => {
			active = false;
		};
	}, [missing]);
	return useCallback((id: string) => known.find((b) => b.id === id) ?? fetched[id], [known, fetched]);
};

/** Which reps the reader messaged about which bills, and when. null while loading. */
const useMyContacts = () => {
	const [contacts, setContacts] = useState<Awaited<ReturnType<typeof Requests.getMyContacts>> | null>(null);
	useEffect(() => {
		let active = true;
		Requests.getMyContacts()
			.then((found) => active && setContacts(found))
			.catch((err) => {
				console.error(err);
				if (active) setContacts([]);
			});
		return () => {
			active = false;
		};
	}, []);
	return contacts;
};

/** When the reader commented on which bills. null while loading or before the backend serves it. */
const useMyComments = () => {
	const [comments, setComments] = useState<{ billId: string; createdAt: string }[] | null>(null);
	useEffect(() => {
		let active = true;
		Requests.getMyComments()
			.then((found) => active && setComments(found ?? []))
			.catch((err) => {
				console.error(err);
				if (active) setComments([]);
			});
		return () => {
			active = false;
		};
	}, []);
	return comments;
};

/** One rep in the reps row. Reports their position on every bill the reader voted on. */
const RepRing = ({
	member,
	onRecentVotes,
}: {
	member: CongressMember;
	onRecentVotes: (id: string, entries: AlignmentEntry[]) => void;
}) => {
	const { score, entries } = useAlignment(member);
	const [profileOpen, setProfileOpen] = useState(false);
	const id = member.bioguideId ?? member.id;

	useEffect(() => {
		onRecentVotes(id, entries);
	}, [id, entries, onRecentVotes]);

	return (
		<li>
			<button
				type='button'
				className='dash-rep'
				onClick={() => setProfileOpen(true)}>
				<span
					className='dash-rep_ring'
					style={{ background: alignmentRing(score) }}>
					<img
						src={member.photoURL ?? member.depiction?.imageUrl ?? ''}
						alt=''
					/>
				</span>
				<span className='dash-rep_text'>
					<span className='dash-rep_name'>{member.name}</span>
					<span className='dash-rep_role'>{repRoleLine(member)}</span>
					{score === null ? (
						<span className='dash-rep_none'>No shared votes yet</span>
					) : (
						<span className='dash-rep_score'>
							<b>{Math.round(score)}%</b> aligned
						</span>
					)}
				</span>
			</button>
			{profileOpen && (
				<RepProfileModal
					member={member}
					onClose={() => setProfileOpen(false)}
				/>
			)}
		</li>
	);
};

const DashboardBody = () => {
	const { user } = useAuthInfo();
	const { senators, houseReps } = useDisplayMember();
	const { voteLog, votedBills, congress } = useDisplayBills();
	const reps = useMemo(() => [...houseReps, ...senators], [houseReps, senators]);
	const followed = useFollowedBills();
	const { topics, markSeen: markTopicSeen } = useTopicBills(congress);
	const subjects = useSubjectCards(congress);

	const contacts = useMyContacts();
	const comments = useMyComments();
	const [repVotes, setRepVotes] = useState<Record<string, AlignmentEntry[]>>({});
	const reportRepVotes = useCallback(
		(id: string, entries: AlignmentEntry[]) => setRepVotes((prev) => ({ ...prev, [id]: entries })),
		[],
	);
	const [sharing, setSharing] = useState<{ title: string; fileName: string; make: () => Promise<Blob> } | null>(null);

	// Opens on suggestions; the circles' numbers say whether the other groups need anything.
	const [groupOpenId, setGroupOpenId] = useState<GroupId | null>('suggested');
	const [squareOpenId, setSquareOpenId] = useState<Record<GroupId, string | null>>({
		suggested: null,
		progress: null,
		concluded: null,
	});
	const [winOpenId, setWinOpenId] = useState<string | null>(null);
	const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
	const rowRef = useRef<HTMLUListElement | null>(null);

	// What's left on a bill, by the same rule as Pending Actions: a vote, and a message to each member
	// whose chamber still has a vote ahead, or to the President while it's on their desk
	// (utils/practical-reps). Each clears once done.
	const { contacted, loaded: contactsLoaded } = useContacts(user.username);
	// Bills whose card the reader opened after their latest action, so "review your vote" clears. Held in
	// memory for the visit, like votes; the bill's latest action date is kept so a newer one asks again.
	const [reviewed, setReviewed] = useState<Record<string, string>>({});
	const needsOf = useCallback(
		(bill: Bill) => {
			const vote = voteLog.find((v) => v.billId === bill.id);
			return {
				// A followed ceremonial naming bill (post offices, federal buildings) doesn't need the reader's vote.
				vote: !vote && !isNamingBill(bill.title),
				// New actions since they voted: the bill may now be one they'd vote on differently.
				review:
					!!vote &&
					new Date(bill.latestAction.actionDate) > new Date(vote.date) &&
					reviewed[bill.id] !== bill.latestAction.actionDate,
				writeTo: practicalMembers(bill, reps).filter((m) => !contacted.has(contactKey(bill.id, m.bioguideId))),
				president: presidentAhead(bill) && !contacted.has(contactKey(bill.id, PRESIDENT)),
			};
		},
		[voteLog, reps, contacted, reviewed],
	);

	const yourVote = useCallback(
		(bill: Bill) => {
			const vote = voteLog.find((v) => v.billId === bill.id);
			return vote ? `You voted ${vote.vote} · ${formatDay(vote.date)}` : undefined;
		},
		[voteLog],
	);

	const repsOn = useCallback(
		(billId: string): RepPosition[] =>
			reps.flatMap((member) => {
				const id = member.bioguideId ?? member.id;
				const entry = repVotes[id]?.find((e) => e.billId === billId);
				return entry ? [{ id, name: repShortName(member), label: positionLabel(entry), matched: entry.matched }] : [];
			}),
		[reps, repVotes],
	);

	const messagedThisWeek = useMemo(
		() => (contacts ?? []).filter((c) => c.createdAt && daysSince(c.createdAt) <= WEEK_DAYS),
		[contacts],
	);
	const messagedIds = useMemo(() => [...new Set(messagedThisWeek.map((c) => c.billId))], [messagedThisWeek]);
	const commentedThisWeek = useMemo(
		() => (comments ?? []).filter((c) => daysSince(c.createdAt) <= WEEK_DAYS),
		[comments],
	);
	const commentedIds = useMemo(() => [...new Set(commentedThisWeek.map((c) => c.billId))], [commentedThisWeek]);
	const lookupIds = useMemo(() => [...new Set([...messagedIds, ...commentedIds])], [messagedIds, commentedIds]);
	const knownBills = useMemo(() => [...votedBills, ...(followed ?? [])], [votedBills, followed]);
	const billById = useBillsById(lookupIds, knownBills);

	// The past week's accomplishments. The goal is motivation: things the reader did (voted, re-voted,
	// wrote to a rep, commented), plus bills that ended the way they voted, the payoff that makes the
	// rest feel worth it. Each card carries a result line when something came of it. Only cards with
	// something in them show, so the section reads as a win, never a scorecard of zeros.
	const achievements = useMemo(() => {
		const thisWeek = (day: string | Date) => daysSince(day) <= WEEK_DAYS;
		const row = (bill: Bill): CardRow => ({ bill, yours: yourVote(bill), reps: repsOn(bill.id) });
		const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
		const findVoted = (id: string) => votedBills.find((b) => b.id === id);
		const movedAfter = (bill: Bill, day: string | Date) => localDay(bill.latestAction.actionDate) > localDay(day);
		// "2 moved since you voted": only said when it's true, so it always reads as progress.
		const result = (n: number, text: string) => (n > 0 ? `${n} ${text}` : undefined);

		// Voted: bills you voted on for the first time or changed your vote on this week. One card;
		// each row says which, and opens the bill's history with your votes in it.
		const votes = voteLog.filter((v) => thisWeek(v.firstVotedAt ?? v.date) || (!!v.revisedAt && thisWeek(v.revisedAt)));
		const votedRows = votes
			.flatMap((v): CardRow[] => {
				const bill = findVoted(v.billId);
				if (!bill) return [];
				const changed = !!v.revisedAt && thisWeek(v.revisedAt);
				return [{ ...row(bill), tag: changed ? 'Changed vote' : 'First vote', history: voteHistory(bill, v) }];
			})
			.sort((a, b) => byLatestAction(a.bill, b.bill));
		const votedMoved = votes.filter((v) => {
			const bill = findVoted(v.billId);
			return bill && movedAfter(bill, v.date);
		}).length;

		const repsWritten = new Set(messagedThisWeek.map((c) => c.bioguideId)).size;
		// One row per bill, naming the reps you wrote to about it.
		const messagedRows: CardRow[] = messagedIds.flatMap((billId) => {
			const bill = billById(billId);
			if (!bill) return [];
			const to = messagedThisWeek
				.filter((c) => c.billId === billId)
				.map((c): RepPosition => {
					const member = reps.find((m) => m.bioguideId === c.bioguideId);
					return {
						id: c.bioguideId,
						name: member ? repShortName(member) : 'Your rep',
						label: `messaged ${formatDay(c.createdAt!)}`,
						matched: null,
					};
				});
			return [{ bill, yours: yourVote(bill), reps: to }];
		});
		const wroteMoved = messagedIds.filter((billId) => {
			const bill = billById(billId);
			const first = messagedThisWeek
				.filter((c) => c.billId === billId)
				.map((c) => c.createdAt!)
				.sort()[0];
			return bill && first && movedAfter(bill, first);
		}).length;

		const commentedBills = commentedIds
			.map((id) => billById(id))
			.filter((b): b is Bill => !!b)
			.sort(byLatestAction);
		const commentedMoved = commentedIds.filter((billId) => {
			const bill = billById(billId);
			const first = commentedThisWeek
				.filter((c) => c.billId === billId)
				.map((c) => c.createdAt)
				.sort()[0];
			return bill && first && movedAfter(bill, first);
		}).length;

		// Went your way: bills that reached an end this week the way you voted. Became law with your
		// yes, or failed with your no. A veto isn't an end (it can be overridden), so it waits.
		const wentYourWay = votedBills
			.filter((b) => thisWeek(b.latestAction.actionDate))
			.filter((b) => {
				const vote = voteLog.find((v) => v.billId === b.id)?.vote;
				return (b.stage === 'Became Law' && vote === 'Yes') || (b.stage === 'Failed' && vote === 'No');
			})
			.sort(byLatestAction);

		// count null while its source is still loading, so a card never flashes 0 and then jumps.
		const tile = (
			id: string,
			count: number | null,
			one: string,
			many: string,
			note: string,
			rows: CardRow[],
			nudge: string,
			resultLine?: string,
		): Card => ({
			id,
			type: 'This week',
			label: plural(count ?? 0, one, many),
			count,
			countLabel: plural(count ?? 0, one, many),
			note: [note, resultLine && `${resultLine}.`].filter(Boolean).join(' '),
			rows,
			// A zero is an invitation: say what would fill the card.
			empty: count === 0 ? nudge : 'Loading these bills…',
			win: true,
			result: resultLine,
			front: many.charAt(0).toUpperCase() + many.slice(1),
		});
		const tiles: Card[] = [
			{
				...tile(
					'win-voted',
					votedRows.length,
					'bill you voted on',
					'bills you voted on',
					'',
					votedRows,
					'Nothing yet this week. Vote on a bill in What’s Moving or the cards above and it counts here.',
					result(votedMoved, 'moved since you voted'),
				),
				icon: 'voted',
			},
			{
				...tile(
					'win-wrote',
					contacts === null ? null : repsWritten,
					'rep you wrote to',
					'reps you wrote to',
					'The bills you wrote to your reps about in the past 7 days.',
					messagedRows,
					'Nothing yet this week. Open any bill and write to your reps about it.',
					result(wroteMoved, 'moved since you wrote'),
				),
				icon: 'wrote',
			},
			{
				...tile(
					'win-commented',
					comments === null ? null : commentedIds.length,
					'bill you commented on',
					'bills you commented on',
					'Bills you joined the discussion on in the past 7 days.',
					commentedBills.map(row),
					'Nothing yet this week. Join the discussion on any bill.',
					result(commentedMoved, 'moved since you commented'),
				),
				icon: 'commented',
			},
			{
				...tile(
					'win-your-way',
					wentYourWay.length,
					'bill went your way',
					'bills went your way',
					'Bills that reached a final outcome in the past 7 days the way you voted: law with your yes, or failed with your no.',
					wentYourWay.map(row),
					'Nothing this week. When a bill you voted on becomes law or fails the way you voted, it counts here.',
				),
				icon: 'wentYourWay',
			},
		];
		// Every card stays up, zeros included: a 0 is a prompt to act, and the circles keep their places.
		return tiles;
	}, [
		voteLog,
		votedBills,
		contacts,
		comments,
		messagedThisWeek,
		messagedIds,
		commentedThisWeek,
		commentedIds,
		billById,
		reps,
		yourVote,
		repsOn,
	]);

	// What you can act on, in three groups by where a bill is in the process: suggestions from the
	// reader's topics and subjects (a row of cards), their bills still in Congress (one list, what needs
	// them first), and their bills that finished (became law or failed).
	const groups = useMemo((): CardGroup[] => {
		const followedIds = new Set((followed ?? []).map((b) => b.id));
		const votedIds = new Set(voteLog.map((v) => v.billId));
		// Followed and voted bills in one list; a bill can be both.
		const mine = new Map<string, Bill>();
		for (const bill of [...votedBills, ...(followed ?? [])]) mine.set(bill.id, bill);
		const inProgress = [...mine.values()].filter((b) => billStillInCongress(b.stage)).sort(byLatestAction);
		const tagOf = (bill: Bill) =>
			followedIds.has(bill.id) && votedIds.has(bill.id)
				? 'Following · Voted'
				: followedIds.has(bill.id)
					? 'Following'
					: 'Voted';
		const record = (stage: string) =>
			votedBills
				.filter((b) => b.stage === stage)
				.sort(byLatestAction)
				.map((bill) => ({ bill, yours: yourVote(bill), reps: repsOn(bill.id) }));
		const passed = record('Became Law');
		const failed = record('Failed');
		const concluded: Card[] = [
			{
				id: 'passed',
				type: 'Became law',
				label: 'Passed: bills you voted on',
				count: passed.length,
				countLabel: 'became law',
				note: 'Bills you voted on that became law: your vote, how each of your reps voted, and the latest action.',
				rows: passed,
				empty: 'None of the bills you voted on has become law yet.',
			},
			{
				id: 'failed',
				type: 'Failed',
				label: 'Failed: bills you voted on',
				count: failed.length,
				countLabel: 'failed',
				note: 'Bills you voted on that failed: your vote, how each of your reps voted, and the latest action.',
				rows: failed,
				empty: 'None of the bills you voted on has failed.',
			},
		];
		// A finished bill's latest action is the one that ended it, so a recent one means it just finished.
		const finishedThisWeek = [...passed, ...failed].filter(
			(r) => daysSince(r.bill.latestAction.actionDate) <= WEEK_DAYS,
		).length;

		// A topic or subject card shows its most recently moved bills, and its number counts the ones among
		// them you haven't seen: moved since you last opened the card. Not the whole pending total, which
		// can run to thousands the card never shows.
		const unseen = (bills: Bill[], seen: Seen) => bills.filter((b) => isUnseen(b, seen.lastSeenAt)).length;
		const rowsOf = (bills: Bill[]) => bills.map((bill) => ({ bill, yours: yourVote(bill) }));
		const newLabel = (n: number) => (n === 0 ? 'nothing new' : 'new since you looked');
		const suggested: Card[] = [
			...(topics ?? []).map((t): Card => {
				const count = unseen(t.bills, t);
				return {
					id: `topic-${t.topic}`,
					type: 'Topic',
					label: t.topic,
					count,
					countLabel: newLabel(count),
					note: `${t.total} pending ${t.total === 1 ? 'bill' : 'bills'} in this topic; the ${t.bills.length} most recently moved are here. Bills drop off once they pass or fail.`,
					rows: rowsOf(t.bills),
					empty: 'No pending bills in this topic right now.',
					topic: t.topic,
				};
			}),
			...(subjects.cards ?? []).map((c): Card => {
				const count = unseen(c.bills, c);
				return {
					id: `subject-${c.id}`,
					type: 'Your subject',
					label: c.label,
					count,
					countLabel: newLabel(count),
					note: `${c.total} pending ${c.total === 1 ? 'bill mentions' : 'bills mention'} "${c.query}" in a title, summary or subject; the ${c.bills.length} most recently moved are here.`,
					rows: rowsOf(c.bills),
					empty: `No pending bills mention "${c.query}" right now. This card fills in as new ones are introduced.`,
					subjectCardId: c.id,
				};
			}),
		];
		const newSinceLooked =
			topics === null || subjects.cards === null ? null : suggested.reduce((n, c) => n + (c.count ?? 0), 0);

		// Bills still in Congress where the reader can do something now, each row saying what. They pulse on
		// the bill's card when opened. Bills with nothing to do right now fold under one line at the bottom,
		// and come back up on their own when there's something again (the other chamber, a veto).
		const progressRows = inProgress.map((bill): CardRow => {
			const need = needsOf(bill);
			const writeTo = [...need.writeTo.map(repShortName), ...(need.president ? ['the President'] : [])];
			const todos = [
				...(need.vote ? ['Vote on it'] : []),
				...(need.review ? ['New actions since you voted: review your vote'] : []),
				...(writeTo.length > 0 ? [`Write to ${writeTo.join(', ')}`] : []),
			];
			return { bill, yours: yourVote(bill), tag: tagOf(bill), todos };
		});
		const needYou = progressRows.filter((r) => r.todos!.length > 0);
		const needsYouCount = followed === null || !contactsLoaded ? null : needYou.length;
		const progressList: Card = {
			id: 'progress-list',
			type: 'In progress',
			label: 'In progress',
			count: needsYouCount,
			countLabel: '',
			note: '',
			rows: needYou,
			waiting: progressRows.filter((r) => r.todos!.length === 0),
			empty: inProgress.length
				? 'Nothing needs you right now.'
				: 'Follow or vote on a bill from its card and it shows up here.',
		};

		const groupCard = (id: GroupId, label: string, count: number | null, countLabel: string): Card => ({
			id,
			type: '', // the name and icon say enough
			label,
			icon: GROUP_ICON[id],
			count,
			countLabel,
			note: '',
			empty: '',
		});
		return [
			{
				id: 'suggested',
				card: { ...groupCard('suggested', 'Suggested for you', newSinceLooked, 'new since you looked'), dark: true },
				cards: suggested,
			},
			{
				id: 'progress',
				card: {
					...groupCard('progress', 'In progress', needsYouCount, needsYouCount === 1 ? 'needs you' : 'need you'),
				},
				cards: [],
				list: progressList,
			},
			{
				id: 'concluded',
				card: groupCard('concluded', 'Concluded', finishedThisWeek, 'finished this past week'),
				cards: concluded,
			},
		];
	}, [needsOf, contactsLoaded, followed, topics, subjects.cards, voteLog, votedBills, yourVote, repsOn]);

	// The open group card (null when closed by clicking it again) and, within it, the open card.
	const openGroup = groups.find((g) => g.id === groupOpenId) ?? null;
	const open = openGroup?.cards.find((c) => c.id === squareOpenId[openGroup.id]) ?? null;
	const openWin = achievements.find((c) => c.id === winOpenId) ?? null;
	// The bill opened from a row pulses what's left on it, as on Pending Actions.
	const selectedKnown = selectedBillId ? knownBills.find((b) => b.id === selectedBillId) : undefined;
	const selectedNeed = selectedKnown ? needsOf(selectedKnown) : null;
	const selectedNeeds = selectedNeed
		? {
				vote: selectedNeed.vote || selectedNeed.review,
				message: selectedNeed.writeTo.length > 0 || selectedNeed.president,
			}
		: undefined;
	// Closing a card the reader opened to review their vote counts as reviewed. On close, not open, so the
	// vote buttons still pulse while it's up.
	const closeSelected = () => {
		if (selectedKnown && selectedNeed?.review)
			setReviewed((prev) => ({ ...prev, [selectedKnown.id]: selectedKnown.latestAction.actionDate }));
		setSelectedBillId(null);
	};
	const setSquare = (group: GroupId, id: string | null) => setSquareOpenId((prev) => ({ ...prev, [group]: id }));
	const openCard = (card: Card) => {
		if (!openGroup) return;
		const group = openGroup.id;
		if (open?.id === card.id) {
			setSquare(group, null);
			return;
		}
		setSquare(group, card.id);
		if (card.subjectCardId && card.count) subjects.markSeen(card.subjectCardId);
		if (card.topic && card.count) markTopicSeen(card.topic);
	};
	const addSubject = async (query: string) => {
		try {
			const card = await subjects.add(query);
			setSquare('suggested', `subject-${card.id}`);
		} catch (err) {
			if (!(err instanceof CardConflict)) throw err;
			if (err.reason === 'duplicate' && err.id !== undefined) {
				setSquare('suggested', `subject-${err.id}`);
				toast('You already have that card.');
			} else {
				toast.error(`You can have up to ${err.max ?? 20} cards. Remove one to add another.`);
			}
		}
	};
	const removeSubject = async (id: number) => {
		try {
			await subjects.remove(id);
			setSquare('suggested', null);
		} catch (err) {
			console.error(err);
			toast.error("Couldn't remove that card. Try again.");
		}
	};
	// "Following 12 bills": the week image's fallback line when nothing is on the radar yet.
	const followingLine = () => {
		const bills = (followed ?? []).filter((b) => billStillInCongress(b.stage)).length;
		return bills > 0 ? `Following ${bills} ${bills === 1 ? 'bill' : 'bills'}` : undefined;
	};
	const shareDashboard = () =>
		setSharing({
			title: 'Share your week',
			fileName: 'delegator-my-week.png',
			make: () =>
				drawDashboardImage({
					// Shared images show only what was done; zeros are prompts for the reader, not for an audience.
					wins: achievements
						.filter((a) => (a.count ?? 0) > 0)
						.map((a) => ({ count: a.count ?? 0, label: firstPerson(a.countLabel) })),
					// The categories added under "where you can take action": topics and subject cards.
					radar: [...(topics ?? []).map((t) => t.topic), ...(subjects.cards ?? []).map((c) => c.label)],
					extra: followingLine(),
				}),
		});

	const scrollCards = (direction: 1 | -1) => {
		const row = rowRef.current;
		if (row) row.scrollBy({ left: direction * row.clientWidth * 0.8 });
	};

	return (
		<main className='feed moving dashboard'>
			<PastelGradient />
			<section className='dash-hello'>
				<h1>
					{greeting()}, {user.username}
				</h1>
				<p>Here's your week in Congress, and where you can make a difference next.</p>
				<button
					type='button'
					className='feed-cta dash-share-week'
					onClick={shareDashboard}>
					Share your week
				</button>
			</section>

			<section
				className='dash-section dash-section--lead'
				aria-labelledby='dash-week-heading'>
				<div className='dash-section_head'>
					<h2 id='dash-week-heading'>Here's what you accomplished this past week</h2>
				</div>
				<CardStrip
					cards={achievements}
					openId={openWin?.id ?? null}
					panelId='dash-win-card'
					label='What you accomplished this past week'
					onOpen={(card) => setWinOpenId((prev) => (prev === card.id ? null : card.id))}
				/>
				{openWin && (
					<OpenCard
						id='dash-win-card'
						card={openWin}
						onSelectBill={setSelectedBillId}
						showTitle={false}
					/>
				)}
			</section>

			<section
				className='dash-section dash-section--lead'
				aria-labelledby='dash-act-heading'>
				<div className='dash-section_head'>
					<h2 id='dash-act-heading'>Here's where you can take action</h2>
				</div>
				<CardStrip
					cards={groups.map((g) => g.card)}
					openId={openGroup?.id ?? null}
					panelId='dash-act-group'
					label='Where you can take action'
					onOpen={(card) => setGroupOpenId((prev) => (prev === card.id ? null : (card.id as GroupId)))}
				/>
				{openGroup && (
					<div
						id='dash-act-group'
						role='region'
						aria-label={openGroup.card.label}>
						<div className='dash-section_head dash-group_head'>
							<p>{GROUP_NOTE[openGroup.id]}</p>
							{openGroup.cards.length > 0 && (
								<div className='dash-cards_controls'>
									{/* Subjects are suggestions, so adding one lives only with them. */}
									{openGroup.id === 'suggested' && subjects.available && <AddCard onAdd={addSubject} />}
									<button
										type='button'
										aria-label='Scroll cards left'
										onClick={() => scrollCards(-1)}>
										<FontAwesomeIcon icon={faChevronLeft} />
									</button>
									<button
										type='button'
										aria-label='Scroll cards right'
										onClick={() => scrollCards(1)}>
										<FontAwesomeIcon icon={faChevronRight} />
									</button>
								</div>
							)}
						</div>
						{openGroup.list && (
							<OpenCard
								id='dash-open-card'
								card={openGroup.list}
								onSelectBill={setSelectedBillId}
								showTitle={false}
							/>
						)}
						{openGroup.cards.length > 0 && (
							<CardStrip
								cards={openGroup.cards}
								openId={open?.id ?? null}
								panelId='dash-open-card'
								label={openGroup.card.label}
								listRef={rowRef}
								onOpen={openCard}
							/>
						)}
						{openGroup.id === 'suggested' && openGroup.cards.length === 0 && topics !== null && (
							<p className='dash-hint'>
								{subjects.available
									? 'Use + to add a card on any subject, or pick topics in Settings → Your topics.'
									: 'Add topics in Settings → Your topics and each one gets its own card.'}
							</p>
						)}
						{open && (
							<OpenCard
								id='dash-open-card'
								card={open}
								onSelectBill={setSelectedBillId}
								onRemove={removeSubject}
							/>
						)}
					</div>
				)}
			</section>

			<section
				className='dash-section'
				aria-labelledby='dash-reps-heading'>
				<div className='dash-section_head'>
					<h2 id='dash-reps-heading'>Your reps</h2>
				</div>
				{reps.length === 0 ? (
					<p className='dash-empty'>Loading your reps…</p>
				) : (
					<ul className='dash-reps'>
						{reps.map((member) => (
							<RepRing
								key={member.bioguideId ?? member.id}
								member={member}
								onRecentVotes={reportRepVotes}
							/>
						))}
					</ul>
				)}
			</section>

			<section
				className='dash-moving'
				aria-labelledby='dash-moving-heading'>
				<div className='dash-section_head'>
					<h2 id='dash-moving-heading'>What's Moving</h2>
					<Link to='/bills'>Browse all bills</Link>
				</div>
				<WhatsMovingList />
			</section>

			{sharing && (
				<SharePreview
					{...sharing}
					onClose={() => setSharing(null)}
				/>
			)}
			{selectedBillId && (
				<SelectedBill
					billId={selectedBillId}
					onClose={closeSelected}
					needs={selectedNeeds}
				/>
			)}
		</main>
	);
};

/** A row of square cards; the open one is outlined. */
const CardStrip = ({
	cards,
	openId,
	panelId,
	label,
	listRef,
	onOpen,
}: {
	cards: Card[];
	openId: string | null;
	panelId: string;
	label: string;
	listRef?: RefObject<HTMLUListElement | null>;
	onOpen: (card: Card) => void;
}) => (
	<ul
		ref={listRef}
		className='dash-cards'
		aria-label={label}>
		{cards.map((card) => (
			<li key={card.id}>
				<button
					type='button'
					className={`dash-card${card.dark ? ' dash-card--dark' : ''}${card.win ? ' dash-card--win' : ''}${card.win && card.count === 0 ? ' is-zero' : ''}${card.id === openId ? ' is-open' : ''}`}
					aria-pressed={card.id === openId}
					aria-controls={panelId}
					// The faces of an accomplishment card are decorative; this says what's on the back.
					aria-label={
						card.win ? `${card.front ? `${card.front}: ` : ''}${card.count ?? 'Loading'} ${card.countLabel}` : undefined
					}
					onClick={() => onOpen(card)}>
					{card.win ? (
						// Front: the icon (or the category's name until it has one) and the number. Opening the
						// card flips it over to the number with what it counts and what came of it.
						<span
							className='dash-flip'
							aria-hidden='true'>
							<span className='dash-flip_face dash-flip_front'>
								{card.icon ? (
									<WinIcon
										name={card.icon}
										className='dash-card_icon'
									/>
								) : (
									<span className='dash-card_count-label'>{card.front}</span>
								)}
								<span className='dash-card_count dash-card_count--front'>{card.count ?? '…'}</span>
							</span>
							<span className='dash-flip_face dash-flip_back'>
								<span className='dash-card_count'>{card.count ?? '…'}</span>
								<span className='dash-card_count-label'>{card.countLabel}</span>
								{card.result && <span className='dash-card_result'>{card.result}</span>}
							</span>
						</span>
					) : (
						<>
							{card.icon && (
								<WinIcon
									name={card.icon}
									className='dash-card_icon dash-card_icon--corner'
								/>
							)}
							<span className='dash-card_top'>
								{card.type && <span className='dash-card_type'>{card.type}</span>}
								<span className='dash-card_label'>{card.label}</span>
							</span>
							<span>
								<span className='dash-card_count'>{card.count ?? '…'}</span>
								<span className='dash-card_count-label'>{card.count === null ? 'loading' : card.countLabel}</span>
							</span>
						</>
					)}
				</button>
			</li>
		))}
	</ul>
);

/** The open card's contents: action items or bill rows. */
const OpenCard = ({
	id,
	card,
	onSelectBill,
	onRemove,
	showTitle = true,
}: {
	id: string;
	card: Card;
	onSelectBill: (billId: string) => void;
	onRemove?: (subjectCardId: number) => void;
	/** Accomplishment cards already say what they are on their flipped side. */
	showTitle?: boolean;
}) => {
	const [showWaiting, setShowWaiting] = useState(false);
	const waitingId = `${id}-waiting`;
	return (
		<div
			id={id}
			className='dash-open'
			role='region'
			aria-label={card.label}>
			<div className='dash-section_head'>
				<div>
					{showTitle && <h3 className='dash-open_title'>{card.label}</h3>}
					{card.note && <p>{card.note}</p>}
				</div>
				<div className='dash-open_tools'>
					{card.subjectCardId !== undefined && onRemove && (
						<button
							type='button'
							className='dash-remove'
							onClick={() => onRemove(card.subjectCardId!)}>
							Remove card
						</button>
					)}
				</div>
			</div>
			{card.rows && card.rows.length > 0 && (
				<ul className='dash-rows'>
					{card.rows.map((row) => (
						<BillRow
							key={row.bill.id}
							row={row}
							onSelectBill={onSelectBill}
						/>
					))}
				</ul>
			)}
			{card.rows?.length === 0 && card.count !== null && <p className='dash-empty'>{card.empty}</p>}
			{card.waiting && card.waiting.length > 0 && (
				<>
					<button
						type='button'
						className='dash-waiting_toggle'
						aria-expanded={showWaiting}
						aria-controls={waitingId}
						onClick={() => setShowWaiting((open) => !open)}>
						{card.waiting.length} {card.waiting.length === 1 ? 'bill' : 'bills'} waiting on their next step
						{showWaiting ? ' · hide' : ' · show'}
					</button>
					{showWaiting && (
						<ul
							id={waitingId}
							className='dash-rows'>
							{card.waiting.map((row) => (
								<BillRow
									key={row.bill.id}
									row={row}
									onSelectBill={onSelectBill}
								/>
							))}
						</ul>
					)}
				</>
			)}
		</div>
	);
};

/** A bill in an open card. On the voted card it also says first vote or changed vote, and can open its history. */
const BillRow = ({ row, onSelectBill }: { row: CardRow; onSelectBill: (billId: string) => void }) => {
	const { bill, yours, reps, tag, history, todos } = row;
	const [showHistory, setShowHistory] = useState(false);
	const historyId = `dash-history-${bill.id}`;
	return (
		<li>
			<button
				type='button'
				className='dash-rows_bill'
				onClick={() => onSelectBill(bill.id)}>
				<span className='dash-rows_title'>
					{tag && <span className={`dash-rows_tag${tag === 'Changed vote' ? ' is-changed' : ''}`}>{tag}</span>}
					<b>{billLabel(bill)}</b> {bill.title}
				</span>
				<span className='dash-rows_meta'>{[bill.stage, yours].filter(Boolean).join(' · ')}</span>
				<span className='dash-rows_latest'>
					Latest action <b>{formatDay(bill.latestAction.actionDate)}</b>
				</span>
				{todos && todos.length > 0 && (
					<span className='dash-rows_todos'>
						{todos.map((todo) => (
							<span
								key={todo}
								className='dash-rows_todo'>
								{todo}
							</span>
						))}
					</span>
				)}
				{reps && reps.length > 0 && (
					<span className='dash-rows_reps'>
						{reps.map((r) => (
							<span
								key={r.id}
								className={`dash-rows_rep${r.matched === true ? ' is-match' : r.matched === false ? ' is-differ' : ''}`}>
								<b>{r.name}</b> {r.label}
								{r.matched === true ? ', like you' : r.matched === false ? ', unlike you' : ''}
							</span>
						))}
					</span>
				)}
			</button>
			{history && history.length > 0 && (
				<>
					<button
						type='button'
						className='dash-history_toggle'
						aria-expanded={showHistory}
						aria-controls={historyId}
						onClick={() => setShowHistory((open) => !open)}>
						{showHistory ? 'Hide history' : 'Show history'}
					</button>
					{showHistory && (
						<ol
							id={historyId}
							className='dash-history'>
							{history.map((e) => (
								<li
									key={e.key}
									className={e.mine ? 'is-mine' : undefined}>
									<span className='dash-history_date'>{formatDay(e.date)}</span>
									<span>{e.text}</span>
								</li>
							))}
						</ol>
					)}
				</>
			)}
		</li>
	);
};

// The accomplishment icons' gradient stops, one set per option; keep ACCENT on the same option as
// $selected-rainbow in _dashboard.scss. Theme tokens, so each follows light and dark.
const ACCENT_OPTIONS = {
	// 1: app blue to app red, the long way round the hue circle (through violet, not brown).
	1: [
		{ offset: '0%', color: 'var(--lightblue)' },
		{ offset: '33%', color: 'color-mix(in oklch longer hue, var(--lightblue) 67%, var(--red))' },
		{ offset: '67%', color: 'color-mix(in oklch longer hue, var(--lightblue) 33%, var(--red))' },
		{ offset: '100%', color: 'var(--red)' },
	],
	// 2: all rusty red, a clay tint into --red into a deeper shade.
	2: [
		{ offset: '0%', color: 'color-mix(in oklch, var(--red) 55%, var(--surface))' },
		{ offset: '50%', color: 'var(--red)' },
		{ offset: '100%', color: 'color-mix(in oklch, var(--red) 75%, var(--ink))' },
	],
	// 3: a short blue start that turns to rust by a third of the way, rust for the rest.
	3: [
		{ offset: '0%', color: 'var(--lightblue)' },
		{ offset: '14%', color: 'color-mix(in oklch longer hue, var(--lightblue) 50%, var(--red))' },
		{ offset: '30%', color: 'var(--red)' },
		{ offset: '100%', color: 'color-mix(in oklch, var(--red) 80%, var(--ink))' },
	],
} as const;
const ACCENT: keyof typeof ACCENT_OPTIONS = 3;

/*
 * The accent gradient as an SVG gradient, defined once for the accomplishment icons (WinIcons.tsx).
 * It spans their 0–64 grid in user space: a bounding-box gradient would vanish on a perfectly
 * straight stroke.
 */
const onInk = (color: string) =>
	color
		.replaceAll('var(--lightblue)', 'var(--ink-lightblue)')
		.replaceAll('var(--red)', 'var(--ink-red)')
		.replaceAll('var(--ink)', 'var(--on-ink)')
		.replaceAll('var(--surface)', 'var(--ink)');

const PastelGradient = () => (
	<svg
		className='dash-defs'
		aria-hidden='true'
		focusable='false'>
		<defs>
			<linearGradient
				id='dash-pastel'
				gradientUnits='userSpaceOnUse'
				x1='0'
				y1='0'
				x2='64'
				y2='0'>
				{ACCENT_OPTIONS[ACCENT].map((stop) => (
					<stop
						key={stop.offset}
						offset={stop.offset}
						style={{ stopColor: stop.color }}
					/>
				))}
			</linearGradient>
			{/* The same gradient for icons on the dark card: the other theme's blue and rust, which were
			    picked to read on a background of that shade. */}
			<linearGradient
				id='dash-pastel-ink'
				gradientUnits='userSpaceOnUse'
				x1='0'
				y1='0'
				x2='64'
				y2='0'>
				{ACCENT_OPTIONS[ACCENT].map((stop) => (
					<stop
						key={stop.offset}
						offset={stop.offset}
						style={{ stopColor: onInk(stop.color) }}
					/>
				))}
			</linearGradient>
			{/* Two roughening filters for the icons: lines wobble like a marker on paper, and the
			    second, lighter pass wobbles differently, like going over a line twice. */}
			<filter
				id='dash-sketch'
				x='-10%'
				y='-10%'
				width='120%'
				height='120%'>
				<feTurbulence
					type='fractalNoise'
					baseFrequency='0.045'
					numOctaves='2'
					seed='3'
				/>
				<feDisplacementMap
					in='SourceGraphic'
					scale='2.4'
				/>
			</filter>
			<filter
				id='dash-sketch-2'
				x='-10%'
				y='-10%'
				width='120%'
				height='120%'>
				<feTurbulence
					type='fractalNoise'
					baseFrequency='0.06'
					numOctaves='2'
					seed='11'
				/>
				<feDisplacementMap
					in='SourceGraphic'
					scale='3.2'
				/>
			</filter>
		</defs>
	</svg>
);
