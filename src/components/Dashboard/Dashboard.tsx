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
import { repRoleLine } from '../../utils/rep-utils';
import { RepProfileModal } from '../RepComponents/RepProfile';
import { SelectedBill, WhatsMoving, WhatsMovingList } from '../WhatsMoving/WhatsMoving';
import { TOPICS_SAVED_EVENT } from '../TopicsDialog';
import { billLabel, daysSince, formatDay, greeting } from './dashboard-utils';
import type { Bill, CongressMember, DashboardCard } from '../../types';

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
	return user.username ? <Dashboard /> : <WhatsMoving />;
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

// How recent a rep's disagreement or a followed bill's move must be to ask for action.
const DISAGREEMENT_DAYS = 30;
const MOVED_DAYS = 7;
const WEEK_DAYS = 7;

type Achievement = { id: string; count: number; label: string };

type ActionItem = {
	key: string;
	kind: 'changed' | 'disagree' | 'moving';
	billId: string;
	title: string;
	why: string;
	actionLabel: string;
};

type CardRow = { bill: Bill; yours?: string };

type Card = {
	id: string;
	type: string;
	label: string;
	count: number | null; // null while loading
	countLabel: string;
	note: string;
	dark?: boolean;
	actions?: ActionItem[];
	rows?: CardRow[];
	empty: string;
	/** Set on cards the reader added, so the open panel can offer "Remove card". */
	subjectCardId?: number;
};

const KIND_LABEL: Record<ActionItem['kind'], string> = {
	moving: 'Still moving',
	disagree: 'Your rep voted differently',
	changed: 'Changed since you voted',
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

type TopicBills = { topic: string; bills: Bill[]; total: number };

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
		Requests.getMyTopics()
			.then((names) =>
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
						return { topic, bills, total: page.total ?? bills.length };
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

	return topics;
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
		setCards((prev) => (prev ?? []).map((c) => (c.id === id ? { ...c, newCount: 0 } : c)));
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

/** One rep in the reps row. Reports their recent recorded votes on bills the reader voted on. */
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
		onRecentVotes(
			id,
			entries.filter(
				(e) => e.kind === 'recorded' && e.bill && daysSince(e.bill.latestAction.actionDate) <= DISAGREEMENT_DAYS,
			),
		);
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
	const topics = useTopicBills(congress);
	const subjects = useSubjectCards(congress);

	const contacts = useMyContacts();
	const [repVotes, setRepVotes] = useState<Record<string, AlignmentEntry[]>>({});
	const reportRepVotes = useCallback(
		(id: string, entries: AlignmentEntry[]) => setRepVotes((prev) => ({ ...prev, [id]: entries })),
		[],
	);

	const [openId, setOpenId] = useState('action');
	// The record panel stays shut until asked for: it's a look back, not something to do.
	const [recordOpenId, setRecordOpenId] = useState<string | null>(null);
	const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
	const rowRef = useRef<HTMLUListElement | null>(null);

	const actions = useMemo(() => {
		const items: ActionItem[] = [];
		const votedIds = new Set(voteLog.map((v) => v.billId));

		// Followed bills that moved lately and can still be shaped.
		for (const bill of followed ?? []) {
			if (votedIds.has(bill.id) || !billStillInCongress(bill.stage)) continue;
			if (daysSince(bill.latestAction.actionDate) > MOVED_DAYS) continue;
			items.push({
				key: `moving-${bill.id}`,
				kind: 'moving',
				billId: bill.id,
				title: `${billLabel(bill)} moved: ${bill.latestAction.text}`,
				why: `You follow ${bill.title}. You haven't voted on it yet.`,
				actionLabel: 'Vote on it',
			});
		}

		// A rep's recorded vote that went the other way, while the bill is still recent.
		for (const member of reps) {
			for (const entry of repVotes[member.bioguideId ?? member.id] ?? []) {
				if (!entry.bill || entry.matched !== false) continue;
				items.push({
					key: `disagree-${member.bioguideId}-${entry.billId}`,
					kind: 'disagree',
					billId: entry.billId,
					title: `${member.name} voted ${entry.position} on ${billLabel(entry.bill)}`,
					why: `You voted ${entry.userVote} on ${entry.bill.title}.`,
					actionLabel: 'Tell them',
				});
			}
		}

		// Bills with new actions since the reader voted (the same check as the bill card's vote buttons).
		for (const vote of voteLog) {
			const bill = votedBills.find((b) => b.id === vote.billId);
			if (!bill || !billStillInCongress(bill.stage)) continue;
			if (new Date(bill.latestAction.actionDate) <= new Date(vote.date)) continue;
			items.push({
				key: `changed-${bill.id}`,
				kind: 'changed',
				billId: bill.id,
				title: `${billLabel(bill)} has new actions since you voted`,
				why: `You voted ${vote.vote} on ${formatDay(vote.date)}. Latest: ${bill.latestAction.text}`,
				actionLabel: 'Review your vote',
			});
		}
		return items;
	}, [followed, reps, repVotes, voteLog, votedBills]);

	// The past week, counted from what the reader did and what happened to the bills they weighed in on.
	// Only tiles with something in them show, so the section reads as a win, never a scorecard of zeros.
	const achievements = useMemo(() => {
		const thisWeek = (day: string | Date) => daysSince(day) <= WEEK_DAYS;
		const votedThisWeek = voteLog.filter((v) => thisWeek(v.date)).length;
		const messagedThisWeek = (contacts ?? []).filter((c) => c.createdAt && thisWeek(c.createdAt)).length;
		const yourBillsMoved = votedBills.filter((b) => thisWeek(b.latestAction.actionDate)).length;
		const becameLaw = votedBills.filter((b) => b.stage === 'Became Law' && thisWeek(b.latestAction.actionDate)).length;
		const repsAgreed = Object.values(repVotes)
			.flat()
			.filter((e) => e.matched === true && e.bill && thisWeek(e.bill.latestAction.actionDate)).length;

		const tiles: Achievement[] = [
			{ id: 'voted', count: votedThisWeek, label: votedThisWeek === 1 ? 'bill you voted on' : 'bills you voted on' },
			{
				id: 'messaged',
				count: messagedThisWeek,
				label: messagedThisWeek === 1 ? 'message to your reps' : 'messages to your reps',
			},
			{
				id: 'agreed',
				count: repsAgreed,
				label: repsAgreed === 1 ? 'time a rep voted your way' : 'times your reps voted your way',
			},
			{
				id: 'moved',
				count: yourBillsMoved,
				label: yourBillsMoved === 1 ? 'bill you voted on moved' : 'bills you voted on moved',
			},
			{
				id: 'law',
				count: becameLaw,
				label: becameLaw === 1 ? 'bill you voted on became law' : 'bills you voted on became law',
			},
		];
		return tiles.filter((t) => t.count > 0);
	}, [voteLog, contacts, votedBills, repVotes]);

	const yourVote = useCallback(
		(bill: Bill) => {
			const vote = voteLog.find((v) => v.billId === bill.id);
			return vote ? `You voted ${vote.vote} · ${formatDay(vote.date)}` : undefined;
		},
		[voteLog],
	);

	// What you can act on: the action card, then the categories you add (follows, topics, subjects).
	const cards = useMemo(() => {
		const following = (followed ?? []).filter((b) => billStillInCongress(b.stage)).sort(byLatestAction);
		const list: Card[] = [
			{
				id: 'action',
				type: 'Act now',
				label: 'Things that need you',
				count: followed === null ? null : actions.length,
				countLabel: actions.length === 0 ? 'all clear' : 'still open',
				note: 'Clears itself as you act and as bills move on.',
				dark: true,
				actions,
				empty: "You're all caught up. Bills you follow and vote on show up here when they move.",
			},
			{
				id: 'following',
				type: 'Following',
				label: 'Bills you follow',
				count: followed === null ? null : following.length,
				countLabel: following.length === 1 ? 'bill' : 'bills',
				note: 'Bills you follow that are still in Congress.',
				rows: following.map((bill) => ({ bill, yours: yourVote(bill) })),
				empty: 'Follow a bill from its card and it shows up here.',
			},
			...(topics ?? []).map((t): Card => ({
				id: `topic-${t.topic}`,
				type: 'Topic',
				label: t.topic,
				count: t.total,
				countLabel: t.total === 1 ? 'pending bill' : 'pending bills',
				note: 'Pending bills, most recently moved first. Bills drop off once they pass or fail.',
				rows: t.bills.map((bill) => ({ bill, yours: yourVote(bill) })),
				empty: 'No pending bills in this topic right now.',
			})),
			...(subjects.cards ?? []).map((c): Card => ({
				id: `subject-${c.id}`,
				type: 'Your subject',
				label: c.label,
				count: c.newCount,
				countLabel: c.newCount === 0 ? 'nothing new' : 'new since you looked',
				note: `${c.total} pending ${c.total === 1 ? 'bill mentions' : 'bills mention'} "${c.query}" in a title, summary or subject. Most recently moved first.`,
				rows: c.bills.map((bill) => ({ bill, yours: yourVote(bill) })),
				empty: `No pending bills mention "${c.query}" right now. This card fills in as new ones are introduced.`,
				subjectCardId: c.id,
			})),
		];
		return list;
	}, [actions, followed, topics, subjects.cards, yourVote]);

	// Your record: how the bills you voted on turned out. A look back, kept apart from what's still open.
	const recordCards = useMemo(() => {
		const record = (stage: string) =>
			votedBills
				.filter((b) => b.stage === stage)
				.sort(byLatestAction)
				.map((bill) => ({ bill, yours: yourVote(bill) }));
		const passed = record('Became Law');
		const failed = record('Failed');
		const list: Card[] = [
			{
				id: 'passed',
				type: 'Your record',
				label: 'Passed: bills you voted on',
				count: passed.length,
				countLabel: 'became law',
				note: 'Bills you voted on that became law, with your vote and the latest action.',
				rows: passed,
				empty: 'None of the bills you voted on has become law yet.',
			},
			{
				id: 'failed',
				type: 'Your record',
				label: 'Failed: bills you voted on',
				count: failed.length,
				countLabel: 'failed',
				note: 'Bills you voted on that failed, with your vote and the latest action.',
				rows: failed,
				empty: 'None of the bills you voted on has failed.',
			},
		];
		return list;
	}, [votedBills, yourVote]);

	const open = cards.find((c) => c.id === openId) ?? cards[0];
	const openRecord = recordCards.find((c) => c.id === recordOpenId) ?? null;
	const openCard = (card: Card) => {
		setOpenId(card.id);
		if (card.subjectCardId && card.count) subjects.markSeen(card.subjectCardId);
	};
	const addSubject = async (query: string) => {
		try {
			const card = await subjects.add(query);
			setOpenId(`subject-${card.id}`);
		} catch (err) {
			if (!(err instanceof CardConflict)) throw err;
			if (err.reason === 'duplicate' && err.id !== undefined) {
				setOpenId(`subject-${err.id}`);
				toast('You already have that card.');
			} else {
				toast.error(`You can have up to ${err.max ?? 20} cards. Remove one to add another.`);
			}
		}
	};
	const removeSubject = async (id: number) => {
		try {
			await subjects.remove(id);
			setOpenId('action');
		} catch (err) {
			console.error(err);
			toast.error("Couldn't remove that card. Try again.");
		}
	};
	const scrollCards = (direction: 1 | -1) => {
		const row = rowRef.current;
		if (row) row.scrollBy({ left: direction * row.clientWidth * 0.8 });
	};

	return (
		<main className='feed moving dashboard'>
			<section className='dash-hello'>
				<h1>
					{greeting()}, {user.username}
				</h1>
				<p>Here's your week in Congress, and where you can make a difference next.</p>
			</section>

			<section
				className='dash-section dash-section--lead'
				aria-labelledby='dash-week-heading'>
				<div className='dash-section_head'>
					<h2 id='dash-week-heading'>Here's what you accomplished this past week</h2>
				</div>
				{achievements.length > 0 ? (
					<ul className='dash-cards dash-wins'>
						{achievements.map((a) => (
							<li key={a.id}>
								<div className='dash-card dash-card--win'>
									<span className='dash-card_count'>{a.count}</span>
									<span className='dash-card_count-label'>{a.label}</span>
								</div>
							</li>
						))}
					</ul>
				) : (
					<p className='dash-empty'>A fresh week. Vote on a bill or message a rep below, and it shows up here.</p>
				)}
			</section>

			<section
				className='dash-section dash-section--lead'
				aria-labelledby='dash-act-heading'>
				<div className='dash-section_head'>
					<div>
						<h2 id='dash-act-heading'>Here's what you can take action on</h2>
						<p>Add a card for anything you care about. Subject cards count what's new since you looked.</p>
					</div>
					<div className='dash-cards_controls'>
						{subjects.available && <AddCard onAdd={addSubject} />}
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
				</div>
				<CardStrip
					cards={cards}
					openId={open.id}
					panelId='dash-open-card'
					label='What you can take action on'
					listRef={rowRef}
					onOpen={openCard}
				/>
				{topics !== null && topics.length === 0 && (subjects.cards ?? []).length === 0 && (
					<p className='dash-hint'>
						{subjects.available
							? 'Use + to add a card on any subject, or pick topics in Settings → Your topics.'
							: 'Add topics in Settings → Your topics and each one gets its own card.'}
					</p>
				)}
				<OpenCard
					id='dash-open-card'
					card={open}
					onSelectBill={setSelectedBillId}
					onRemove={removeSubject}
				/>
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
				className='dash-section'
				aria-labelledby='dash-record-heading'>
				<div className='dash-section_head'>
					<div>
						<h2 id='dash-record-heading'>Your record</h2>
						<p>How the bills you voted on turned out.</p>
					</div>
				</div>
				<CardStrip
					cards={recordCards}
					openId={openRecord?.id ?? null}
					panelId='dash-record-card'
					label='Your record'
					onOpen={(card) => setRecordOpenId((prev) => (prev === card.id ? null : card.id))}
				/>
				{openRecord && (
					<OpenCard
						id='dash-record-card'
						card={openRecord}
						onSelectBill={setSelectedBillId}
					/>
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

			{selectedBillId && (
				<SelectedBill
					billId={selectedBillId}
					onClose={() => setSelectedBillId(null)}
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
					className={`dash-card${card.dark ? ' dash-card--dark' : ''}${card.id === openId ? ' is-open' : ''}`}
					aria-pressed={card.id === openId}
					aria-controls={panelId}
					onClick={() => onOpen(card)}>
					<span className='dash-card_top'>
						<span className='dash-card_type'>{card.type}</span>
						<span className='dash-card_label'>{card.label}</span>
					</span>
					<span>
						<span className='dash-card_count'>{card.count ?? '…'}</span>
						<span className='dash-card_count-label'>{card.count === null ? 'loading' : card.countLabel}</span>
					</span>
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
}: {
	id: string;
	card: Card;
	onSelectBill: (billId: string) => void;
	onRemove?: (subjectCardId: number) => void;
}) => {
	const items = card.actions ?? card.rows ?? [];
	return (
		<div
			id={id}
			className='dash-open'
			role='region'
			aria-label={card.label}>
			<div className='dash-section_head'>
				<div>
					<h3 className='dash-open_title'>{card.label}</h3>
					<p>{card.note}</p>
				</div>
				{card.subjectCardId !== undefined && onRemove && (
					<button
						type='button'
						className='dash-remove'
						onClick={() => onRemove(card.subjectCardId!)}>
						Remove card
					</button>
				)}
			</div>
			{card.actions && card.actions.length > 0 && (
				<ol className='dash-actions'>
					{card.actions.map((item) => (
						<li key={item.key}>
							<p className={`dash-actions_kind dash-actions_kind--${item.kind}`}>{KIND_LABEL[item.kind]}</p>
							<h3>{item.title}</h3>
							<p className='dash-actions_why'>{item.why}</p>
							<button
								type='button'
								className='feed-cta feed-cta--primary'
								onClick={() => onSelectBill(item.billId)}>
								{item.actionLabel}
							</button>
						</li>
					))}
				</ol>
			)}
			{card.rows && card.rows.length > 0 && (
				<ul className='dash-rows'>
					{card.rows.map(({ bill, yours }) => (
						<li key={bill.id}>
							<button
								type='button'
								onClick={() => onSelectBill(bill.id)}>
								<span className='dash-rows_title'>
									<b>{billLabel(bill)}</b> {bill.title}
								</span>
								<span className='dash-rows_meta'>{[bill.stage, yours].filter(Boolean).join(' · ')}</span>
								<span className='dash-rows_latest'>
									Latest action <b>{formatDay(bill.latestAction.actionDate)}</b>
								</span>
							</button>
						</li>
					))}
				</ul>
			)}
			{items.length === 0 && card.count !== null && <p className='dash-empty'>{card.empty}</p>}
		</div>
	);
};
