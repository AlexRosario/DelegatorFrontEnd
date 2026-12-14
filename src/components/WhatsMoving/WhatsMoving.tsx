import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { Header } from '../HeaderComponent';
import { useAuthInfo } from '../../providers/AuthProvider';
import { BillProvider } from '../../providers/BillProvider';
import { MemberProvider } from '../../providers/MemberProvider';
import { Requests } from '../../api';
import BillCard from '../BillComponents/BillCard';
import type { AttentionSource, Bill, WhatsMovingEntry, WhatsMovingTab } from '../../types';
import { mockWhatsMoving } from './mockWhatsMoving';
import { TOPICS_SAVED_EVENT } from '../TopicsDialog';

/*
 * What's Moving: the home page. Every pending bill in the current Congress,
 * closest to becoming law first and ordered by pertinence to the reader, each
 * with one action. The server ranks entries and writes each line; this page
 * only renders them. The list scrolls inside its own box (about 5 rows tall)
 * and loads more as it nears the bottom. Choosing a row opens that bill's full
 * card below the list, where voting and messaging already live.
 * Spec: "Bill Log Spec" doc, section "Closest to becoming law (v2)".
 */

// Trending: one national ranking by attention over the last 7 days, the same for everyone:
// congress.gov's most-viewed list, GDELT's daily TV reports and news outlet feeds
// (spec: "Decided 2026-12-10: one combined Trending list").
const TABS: [WhatsMovingTab, string][] = [
	['pertinent', 'Most pertinent'],
	['trending', 'Trending'],
];

const ACTION_LABELS: Record<WhatsMovingEntry['action'], string> = {
	vote: 'Vote',
	message: 'Message your rep',
	read: 'Read summary',
};

const shortDate = new Intl.DateTimeFormat('en-US', {
	month: 'short',
	day: 'numeric',
});

// C-SPAN "shows" are event titles and can run past 100 characters; cut at a word, full title on hover.
const SHOW_MAX = 60;
const shortShow = (show: string) => {
	if (show.length <= SHOW_MAX) return show;
	const cut = show.slice(0, SHOW_MAX);
	return `${cut.slice(0, cut.lastIndexOf(' ') > 30 ? cut.lastIndexOf(' ') : SHOW_MAX).replace(/[\s,.:;…-]+$/, '')}…`;
};

// eventDate is a plain day ("2026-11-19"). Parse it as a local calendar day;
// new Date("2026-11-19") would be UTC midnight, the evening before in the US.
function localDay(day: string): Date {
	const [y, m, d] = day.slice(0, 10).split('-').map(Number);
	return new Date(y, m - 1, d);
}

// "Today", "Yesterday", "3 days ago", then a calendar date.
function whenLabel(day: string): string {
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const date = localDay(day);
	const days = Math.round((today.getTime() - date.getTime()) / 86_400_000);
	if (days <= 0) return 'Today';
	if (days === 1) return 'Yesterday';
	if (days < 7) return `${days} days ago`;
	return shortDate.format(date);
}

type LoadState = 'loading' | 'ready' | 'error';

// Local testing: open the page with ?asOf=2026-11-21 to see the log as of that day
// (local bill data can be weeks old). Never read in production builds.
const DEV_AS_OF = import.meta.env.DEV
	? (new URLSearchParams(window.location.search).get('asOf') ?? undefined)
	: undefined;

const EntryRow = ({
	entry,
	rank,
	isSignedIn,
	selected,
	onSelect,
}: {
	entry: WhatsMovingEntry;
	rank: number;
	isSignedIn: boolean;
	selected: boolean;
	onSelect: () => void;
}) => {
	// Signed-out readers can open and read any bill; acting on one needs an account.
	const needsAccount = !isSignedIn && entry.action !== 'read';
	// Before the President, messaging includes the White House (see PresidentContact).
	const actionLabel =
		entry.action === 'message' && entry.tier === 'toPresident' ? 'Tell the President' : ACTION_LABELS[entry.action];

	// Articles are linked; on-air mentions name the show and date only. GDELT's report PDFs are never linked
	// (decided 2026-12-10); any other kind is ignored.
	const coverage = entry.coverage?.filter((c) => c.kind === 'news' || c.kind === 'broadcast') ?? [];

	return (
		<li className={`moving-row${selected ? ' is-selected' : ''}`}>
			<div className='moving-row_main'>
				<span
					className='moving-row_rank'
					aria-hidden='true'>
					{rank}
				</span>
				<button
					type='button'
					className='moving-row_body'
					aria-pressed={selected}
					aria-controls='moving-selected-bill'
					onClick={onSelect}>
					<span className='moving-row_title'>{entry.title}</span>
					<span className='moving-row_line'>{entry.line}</span>
					{entry.headline && <span className='moving-row_headline'>{entry.headline}</span>}
					{entry.whyYou && <span className='moving-row_why'>{entry.whyYou}</span>}
					<span className='moving-row_meta'>
						{entry.eventDate && <time dateTime={entry.eventDate}>{whenLabel(entry.eventDate)}</time>}
						{entry.tags.map((tag) => (
							<span
								key={tag}
								className='moving-row_tag'>
								{tag}
							</span>
						))}
					</span>
				</button>
				{needsAccount ? (
					<Link
						to='/register'
						className='feed-cta moving-row_action'>
						{actionLabel}
					</Link>
				) : (
					<button
						type='button'
						className={`feed-cta moving-row_action${entry.action === 'read' ? '' : ' feed-cta--primary'}`}
						onClick={onSelect}>
						{actionLabel}
					</button>
				)}
			</div>
			{coverage.length > 0 && (
				<details className='moving-row_coverage'>
					<summary>Where it's being discussed ({coverage.length})</summary>
					<ul>
						{coverage.map((c) => (
							<li key={c.kind === 'news' ? c.url : `${c.outlet}|${c.show}|${c.date}`}>
								{c.kind === 'news' ? (
									<a
										href={c.url}
										target='_blank'
										rel='noopener noreferrer'>
										{c.outlet}
									</a>
								) : (
									<span title={c.show}>
										{c.outlet}, {shortShow(c.show)}
									</span>
								)}{' '}
								· <time dateTime={c.date}>{shortDate.format(localDay(c.date))}</time>
							</li>
						))}
					</ul>
				</details>
			)}
		</li>
	);
};

// Credit under the Trending list: every source it draws on, linked. GDELT's terms require the credit and link.
const SourcesCredit = ({ sources }: { sources: AttentionSource[] }) => {
	const allStale = sources.length > 0 && sources.every((s) => s.stale);
	const lastGood = sources
		.map((s) => s.lastSuccessOn)
		.filter((d): d is string => Boolean(d))
		.sort()
		.pop();
	const [open, setOpen] = useState(false);
	const panelId = useId();
	return (
		<div className='moving-sources'>
			<p>
				Ranked from{' '}
				{sources.map((s, i) => (
					<span key={s.name}>
						{i > 0 && (i === sources.length - 1 ? ' and ' : ', ')}
						<a
							href={s.url}
							target='_blank'
							rel='noopener noreferrer'>
							{s.name}
						</a>
					</span>
				))}
				. Same list for everyone.
				{allStale && lastGood && ` Not updated since ${shortDate.format(localDay(lastGood))}.`}{' '}
				<button
					type='button'
					className='moving-sources_info'
					aria-expanded={open}
					aria-controls={panelId}
					onClick={() => setOpen((o) => !o)}>
					<FontAwesomeIcon icon={faCircleInfo} /> How Trending works
				</button>
			</p>
			{open && (
				<div
					id={panelId}
					className='moving-sources_panel'>
					<p>Trending ranks bills by how much attention they got over the last 7 days, using three kinds of sources:</p>
					<ul>
						<li>The bills people viewed most on Congress.gov.</li>
						<li>
							GDELT's daily reports, Today's Trends on Capitol Hill and Today's Media Trends. They're AI-written
							summaries of C-SPAN, CNN, Fox News and MS NOW coverage. We use AI to pick out which bills each report
							mentions, and a bill counts more when several reports mention it.
						</li>
						<li>Articles from the news outlets listed above.</li>
					</ul>
					<p>
						GDELT's reports help decide what's trending, but we don't quote them or link to them. Under a bill, "Where
						it's being discussed" links to the articles and names the TV or C-SPAN show and date where it came up.
					</p>
				</div>
			)}
		</div>
	);
};

// The chosen bill's full card, in a pop-up centered on the screen. Portaled to <body> so
// no ancestor can clip or offset it; React context (bill/member providers) still flows through.
const SelectedBill = ({ billId, onClose }: { billId: string; onClose: () => void }) => {
	const [bill, setBill] = useState<Bill | null>(null);
	const [state, setState] = useState<LoadState>('loading');
	const closeRef = useRef<HTMLButtonElement | null>(null);

	useEffect(() => {
		const controller = new AbortController();
		setState('loading');
		Requests.getBillById(billId, controller.signal).then((b) => {
			if (controller.signal.aborted) return;
			setBill(b);
			setState(b ? 'ready' : 'error');
		});
		return () => controller.abort();
	}, [billId]);

	// Focus moves into the pop-up once, on open; the latest onClose is read through a ref so
	// parent re-renders (a new arrow each time) never re-run this and steal focus.
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;
	useEffect(() => {
		closeRef.current?.focus();
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, []);

	return createPortal(
		<div
			className='rep-modal-backdrop'
			onClick={onClose}>
			<section
				id='moving-selected-bill'
				className='moving-selected'
				role='dialog'
				aria-modal='true'
				aria-label={bill ? bill.title : 'Bill'}
				aria-live='polite'
				onClick={(e) => e.stopPropagation()}>
				<button
					ref={closeRef}
					type='button'
					className='moving-selected_close'
					onClick={onClose}>
					Close ✕
				</button>
				{state === 'loading' && <p className='feed-empty'>Loading the bill…</p>}
				{state === 'error' && <p className='feed-empty'>This bill couldn't be loaded.</p>}
				{state === 'ready' && bill && (
					<BillCard
						key={bill.id}
						bill={bill}
					/>
				)}
			</section>
		</div>,
		document.body,
	);
};

export const WhatsMoving = () => {
	const { user } = useAuthInfo();
	const isSignedIn = Boolean(user.username);
	const [tab, setTab] = useState<WhatsMovingTab>('pertinent');
	const [entries, setEntries] = useState<WhatsMovingEntry[]>([]);
	const [nextCursor, setNextCursor] = useState<string | null>(null);
	const [state, setState] = useState<LoadState>('loading');
	const [loadingMore, setLoadingMore] = useState(false);
	const [isSample, setIsSample] = useState(false);
	const [sources, setSources] = useState<AttentionSource[]>([]); // Trending credit
	const [retryKey, setRetryKey] = useState(0);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const scrollRef = useRef<HTMLDivElement | null>(null);
	const sentinelRef = useRef<HTMLLIElement | null>(null);

	// First page whenever the tab changes or the reader signs in or out
	// (signed-in readers get their own ordering).
	useEffect(() => {
		const controller = new AbortController();
		setState('loading');
		setSelectedId(null);
		Requests.getWhatsMoving(tab, { asOf: DEV_AS_OF, signal: controller.signal })
			.then((data) => {
				setEntries(data.entries);
				setNextCursor(data.nextCursor ?? null);
				setSources(data.sources ?? []);
				setIsSample(false);
				setState('ready');
				scrollRef.current?.scrollTo({ top: 0 });
			})
			.catch((err: unknown) => {
				if (controller.signal.aborted) return;
				// Local development shows sample rows when the local backend isn't
				// running or lacks GET /log. Production shows the error instead.
				if (import.meta.env.DEV) {
					const mock = mockWhatsMoving(tab);
					setEntries(mock.entries);
					setSources(mock.sources ?? []);
					setNextCursor(null);
					setIsSample(true);
					setState('ready');
					return;
				}
				console.error(err);
				setState('error');
			});
		return () => controller.abort();
	}, [tab, retryKey, isSignedIn]);

	// Settings → Your topics changes the order: start again from page 1.
	useEffect(() => {
		const reload = () => setRetryKey((k) => k + 1);
		window.addEventListener(TOPICS_SAVED_EVENT, reload);
		return () => window.removeEventListener(TOPICS_SAVED_EVENT, reload);
	}, []);

	// Load the next page when the last row scrolls into view: inside the list box on desktop,
	// or in the page on phones, where the box doesn't scroll (see _whats-moving.scss).
	useEffect(() => {
		const sentinel = sentinelRef.current;
		if (!sentinel || !nextCursor || loadingMore) return;
		const box = scrollRef.current;
		const root = box && getComputedStyle(box).overflowY !== 'visible' ? box : null;
		const observer = new IntersectionObserver(
			([hit]) => {
				if (!hit.isIntersecting) return;
				setLoadingMore(true);
				Requests.getWhatsMoving(tab, { cursor: nextCursor, asOf: DEV_AS_OF })
					.then((data) => {
						setEntries((prev) => {
							const seen = new Set(prev.map((e) => e.billId));
							return [...prev, ...data.entries.filter((e) => !seen.has(e.billId))];
						});
						setNextCursor(data.nextCursor ?? null);
					})
					.catch((err) => console.error(err))
					.finally(() => setLoadingMore(false));
			},
			{ root, rootMargin: '0px 0px 200px 0px' },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [tab, nextCursor, loadingMore, entries.length]);

	return (
		<div className='feed-page'>
			<Header />
			<BillProvider>
				<MemberProvider>
					<main className='feed moving'>
						<section className='feed-hero'>
							<h1>Rippling</h1>
							<p className='feed-hero_lede'>
								Every bill still alive in Congress, closest to becoming law first, and the one thing you can do about
								each.
							</p>
							<div className='feed-hero_ctas'>
								{!isSignedIn && (
									<>
										<Link
											to='/register'
											className='feed-cta feed-cta--primary'>
											Create account
										</Link>
										<Link
											to='/home'
											className='feed-cta'>
											Sign in
										</Link>
										{/* Signed-in readers reach Bills from the header nav. */}
										<Link
											to='/bills'
											className='feed-cta feed-cta--plain'>
											Browse bills →
										</Link>
									</>
								)}
								<Link
									to='/feed'
									className='feed-cta feed-cta--plain'>
									The Feed →
								</Link>
							</div>
						</section>

						{TABS.length > 1 && (
							<div
								className='feed-filters'
								role='tablist'
								aria-label="What's Moving">
								<div className='feed-filters_categories'>
									{TABS.map(([value, label]) => (
										<button
											key={value}
											type='button'
											role='tab'
											aria-selected={tab === value}
											className={`feed-chip${tab === value ? ' is-active' : ''}`}
											onClick={() => setTab(value)}>
											{label}
										</button>
									))}
								</div>
							</div>
						)}

						<div className='feed-wire-head'>
							<span>{tab === 'pertinent' ? 'Closest to becoming law' : 'Getting attention'}</span>
							<span>
								{isSample
									? 'Sample data (dev only)'
									: DEV_AS_OF
										? `As of ${DEV_AS_OF} (dev only)`
										: tab === 'trending'
											? 'This week'
											: 'Pending bills'}
							</span>
						</div>

						{state === 'loading' && <p className='feed-empty'>Loading what's moving…</p>}

						{state === 'error' && (
							<p className='feed-empty'>
								This list couldn't be loaded.{' '}
								<button
									type='button'
									className='feed-retry'
									onClick={() => setRetryKey((k) => k + 1)}>
									Try again
								</button>
							</p>
						)}

						{state === 'ready' &&
							(entries.length ? (
								<div
									ref={scrollRef}
									className='moving-scroll'
									tabIndex={0}
									aria-label={
										tab === 'trending'
											? 'Bills getting the most attention this week.'
											: 'Pending bills, closest to becoming law first. Scroll for more.'
									}>
									<ol className='moving-list'>
										{entries.map((entry, i) => (
											<EntryRow
												key={entry.billId}
												entry={entry}
												rank={entry.rank ?? i + 1}
												isSignedIn={isSignedIn}
												selected={selectedId === entry.billId}
												onSelect={() => setSelectedId(selectedId === entry.billId ? null : entry.billId)}
											/>
										))}
										{nextCursor && (
											<li
												ref={sentinelRef}
												className='moving-more'>
												{loadingMore ? 'Loading more…' : ''}
											</li>
										)}
									</ol>
								</div>
							) : tab === 'trending' ? (
								<p className='feed-empty'>
									Trending updates daily from Congress.gov, TV and C-SPAN coverage, and news outlets. Check back
									tomorrow.
								</p>
							) : (
								<p className='feed-empty'>
									No pending bills right now. <Link to='/bills'>Browse all bills</Link>
								</p>
							))}

						{tab === 'trending' && state === 'ready' && sources.length > 0 && <SourcesCredit sources={sources} />}

						{selectedId && (
							<SelectedBill
								billId={selectedId}
								onClose={() => setSelectedId(null)}
							/>
						)}
					</main>
				</MemberProvider>
			</BillProvider>
		</div>
	);
};
