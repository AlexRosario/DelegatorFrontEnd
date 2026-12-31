import { useState, useRef, useEffect, useMemo } from 'react';
import DOMPurify from 'dompurify';
import type { Bill } from '../../types';
import { VoteButtons } from './VoteButtons';
import { ComButton } from './ComButton';
import { FollowButton } from './FollowButton';
import { Requests } from '../../api';
import { Link } from 'react-router-dom';
import { useOnScreen } from '../../hooks/useOnScreen';
import { BillChat } from './BillChat';
import { ConstituentVotes } from './ConstituentVotes';
import { chamberPassage, PASSAGE_LABEL } from '../../utils/passage-utils';
import { AiSummaryView } from './AiSummaryView';
import { AiChangesView } from './AiChangesView';
import { useDisplayBills } from '../../providers/BillProvider';
import { BillFullText } from './BillFullText';
import type { AiSummary } from '../../types';

const TRANSLATE_ERRORS: Record<string, string> = {
	login_required: 'Sign in to generate a plain-English summary.',
	quota_exceeded: "You've reached today's limit for new summaries. Try again tomorrow.",
	too_long: 'This bill is too long to summarize automatically yet.',
	no_text: 'No bill text available to summarize yet.',
};
export const BillCard = ({
	bill,
	className,
	onClick,
	needs,
}: {
	bill: Bill;
	className?: string;
	onClick?: () => void | number;
	needs?: { vote: boolean; message: boolean }; // Pending Actions: highlight what's still to do
}) => {
	const userString = localStorage.getItem('user');
	const user = userString ? JSON.parse(userString) : null;
	// The AI summary usually rides in the payload (backfill); otherwise the
	// button below generates it on demand.
	const [aiSummary, setAiSummary] = useState<AiSummary | null>(bill.aiSummary ?? null);
	const { voteLog } = useDisplayBills();
	const myVote = user ? voteLog.find((vote) => vote.userId === user.id && vote.billId === bill.id) : undefined;
	// Flip state: cards open on the CRS summary; the "Plain English" button flips
	// to the AI summary. Bills with no CRS summary show the AI summary up front.
	const [showTranslation, setShowTranslation] = useState(false);
	const [isTranslating, setIsTranslating] = useState(false);
	const [translateError, setTranslateError] = useState<string | null>(null);
	const [chatOpen, setChatOpen] = useState(false);
	const [fullTextOpen, setFullTextOpen] = useState(false);
	const [commentCount, setCommentCount] = useState(bill.commentCount ?? 0);

	// Measure the slide area so each column is exactly one card-width "page",
	// turning overflowing content into horizontally-scrollable slides (no vertical scroll).
	const slidesRef = useRef<HTMLDivElement | null>(null);
	const [slideWidth, setSlideWidth] = useState(0);
	useEffect(() => {
		const el = slidesRef.current;
		if (!el) return;
		const update = () => setSlideWidth(el.clientWidth);
		update();
		const ro = new ResizeObserver(update);
		ro.observe(el);
		return () => ro.disconnect();
	}, []);

	// Render the heavy summary HTML only while the card is on-screen (fixed card
	// height → no layout shift). The full summary rides in the payload, so no
	// per-card fetch is needed — this just defers the expensive column layout.
	const cardRef = useRef<HTMLDivElement | null>(null);
	const isVisible = useOnScreen(cardRef);

	// Slide paging: arrows scroll whichever face is currently showing.
	const backSlidesRef = useRef<HTMLDivElement | null>(null);
	const activeSlides = () => (showTranslation && aiSummary ? backSlidesRef.current : slidesRef.current);

	// Start every card on its FIRST slide — the summary renders in lazily, and
	// without this the browser's scroll anchoring can leave the strip scrolled.
	useEffect(() => {
		if (isVisible && slidesRef.current) slidesRef.current.scrollLeft = 0;
	}, [isVisible]);

	// Track "slide X of N" for the visible face (drives the top indicator and the
	// arrows — both only show when there's more than one slide).
	const [slidePage, setSlidePage] = useState({ index: 1, count: 1 });
	useEffect(() => {
		const el = activeSlides();
		if (!el) {
			setSlidePage({ index: 1, count: 1 });
			return;
		}
		const measure = () => {
			const gap = parseFloat(getComputedStyle(el).columnGap || '0') || 0;
			const step = el.clientWidth + gap; // one slide + its gap
			if (step <= 0) return;
			const count = Math.max(1, Math.round((el.scrollWidth + gap) / step));
			const index = Math.min(count, Math.round(el.scrollLeft / step) + 1);
			setSlidePage({ index, count });
		};
		// Measure after the column layout settles, then follow the user's scrolling.
		const raf = requestAnimationFrame(measure);
		el.addEventListener('scroll', measure, { passive: true });
		return () => {
			cancelAnimationFrame(raf);
			el.removeEventListener('scroll', measure);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isVisible, slideWidth, showTranslation, aiSummary]);

	const scrollSlides = (direction: 1 | -1) => {
		const el = activeSlides();
		if (!el) return;
		const gap = parseFloat(getComputedStyle(el).columnGap || '0') || 0;
		el.scrollBy({ left: direction * (el.clientWidth + gap), behavior: 'smooth' });
	};
	// The backend serializes a missing CRS summary as this string (or null).
	const hasSummary = Boolean(bill.summary) && bill.summary !== 'No Summary Available';
	// The bill's newest published text (served from our DB with the bill).
	const fullTextUrl = bill.textVersions?.url ?? null;
	// Single sanitization choke point for the summary HTML injected below.
	const safeSummaryHtml = useMemo(() => DOMPurify.sanitize(bill.summary), [bill.summary]);

	// How each chamber passed the bill (roll call vs voice/unanimous) — surfacing
	// unrecorded passage is deliberate: ambiguity should be visible.
	const housePassage = useMemo(() => chamberPassage(bill.actions, 'House'), [bill.actions]);
	const senatePassage = useMemo(() => chamberPassage(bill.actions, 'Senate'), [bill.actions]);

	const handleTranslate = async () => {
		// On-demand fallback for bills the backfill hasn't reached. When it lands, the card flips to it.
		if (isTranslating) return;
		setIsTranslating(true);
		setTranslateError(null);
		try {
			const summary = await Requests.translateLegalBill(bill.id);
			setAiSummary(summary);
			setShowTranslation(true);
		} catch (err) {
			console.error('Summary generation failed:', err);
			const code = err instanceof Error ? err.message : '';
			setTranslateError(TRANSLATE_ERRORS[code] ?? 'Summary unavailable right now — please try again later.');
		} finally {
			setIsTranslating(false);
		}
	};

	return (
		<div
			ref={cardRef}
			// Chamber accent: House bills carry the brand red, Senate the brand blue.
			className={`bill-card ${bill.originChamberCode === 'S' ? 'bill-card--senate' : 'bill-card--house'}${
				className ? ` ${className}` : ''
			}`}
			onClick={onClick}>
			<div className='bill-header'>
				<div className='bill-header_top'>
					<b>{`${bill.type}${bill.number}`}</b>
					{!user ? (
						<Link
							to='/sign-in'
							className='bill-card_sign-in-link'>
							Sign in to Vote
						</Link>
					) : (
						// Every tab: before voting, both buttons; after, the choice is marked and the other changes it.
						<VoteButtons
							bill={bill}
							highlight={needs?.vote}
						/>
					)}
				</div>
				<div className='bill-header_bottom'>{!hasSummary ? <b>{bill.title}</b> : ''}</div>
				{(bill.stage || housePassage || senatePassage) && (
					<div className='passage-methods'>
						{bill.stage && (
							<span
								className={`stage-chip ${
									bill.stage === 'Became Law'
										? 'stage-law'
										: bill.stage === 'Vetoed' || bill.stage === 'Failed'
											? 'stage-dead'
											: ''
								}`}
								title='Where this bill is in the legislative process'>
								{bill.stage}
							</span>
						)}
						{housePassage && (
							<span
								className={`passage-chip passage-${housePassage}`}
								title={
									housePassage === 'roll-call'
										? 'Individual House votes were recorded'
										: 'The House passed this without recording individual votes'
								}>
								House: {PASSAGE_LABEL[housePassage]}
							</span>
						)}
						{senatePassage && (
							<span
								className={`passage-chip passage-${senatePassage}`}
								title={
									senatePassage === 'roll-call'
										? 'Individual Senate votes were recorded'
										: 'The Senate passed this without recording individual votes'
								}>
								Senate: {PASSAGE_LABEL[senatePassage]}
							</span>
						)}
					</div>
				)}
			</div>
			{/* Front: the official (Library of Congress) summary, then the full bill a slide later. Back: the
			    AI plain-English summary on its own. The chat panel overlays whichever face is showing. */}
			<div className={`bill-content-flip ${showTranslation && aiSummary ? 'flipped' : ''}`}>
				<div className='bill-content-flip-inner'>
					<div className='bill-flip-face'>
						{/* Overflowing content auto-flows into horizontal, scrollable slides.
						    Columns ONLY on the slides class — .bill-no-summary has no
						    horizontal-scroll containment, so columns there spill past the card. */}
						<div
							className={`${hasSummary ? 'bill-slides' : 'bill-no-summary'}`}
							ref={slidesRef}
							style={hasSummary && slideWidth ? { columnWidth: `${slideWidth}px` } : undefined}>
							{/* First, so someone coming back to a bill sees what's different before rereading it. */}
							{isVisible && bill.aiChanges && (
								<AiChangesView
									changes={bill.aiChanges}
									votedAt={myVote ? new Date(myVote.date) : null}
								/>
							)}
							{/* With no official summary, the full-bill slide says so; skip the backend's "No Summary Available". */}
							{isVisible && (hasSummary || !fullTextUrl) && (
								<div dangerouslySetInnerHTML={{ __html: safeSummaryHtml }} />
							)}
							{isVisible && fullTextUrl && (
								<div className='bill-fulltext-slide'>
									<p>
										{hasSummary
											? 'The summary is the short version. The full bill is the text as Congress last published it.'
											: 'There’s no official summary yet, but you can read the bill itself.'}
									</p>
									<button
										type='button'
										className='bill-url'
										onClick={() => {
											setChatOpen(false);
											setFullTextOpen(true);
										}}>
										Read the full bill
									</button>
								</div>
							)}
							{translateError && <div className='translate-error'>{translateError}</div>}
							<div className='vote-status'>
								<div>{bill.latestAction.text}</div>
								<b>{bill.latestAction.actionDate}</b>
							</div>
							{/* How app users in the viewer's state and district voted: last on both sides. */}
							<ConstituentVotes
								billId={bill.id}
								active={isVisible && !showTranslation}
							/>
						</div>
					</div>
					<div className='bill-flip-face bill-flip-back'>
						<div
							className='bill-slides'
							ref={backSlidesRef}
							style={slideWidth ? { columnWidth: `${slideWidth}px` } : undefined}>
							{isVisible && aiSummary && <AiSummaryView summary={aiSummary} />}
							{aiSummary && (
								<ConstituentVotes
									billId={bill.id}
									active={isVisible && showTranslation}
								/>
							)}
						</div>
					</div>
				</div>
				{slidePage.count > 1 && !chatOpen && !fullTextOpen && (
					<div className='slide-indicator'>
						{slidePage.index} / {slidePage.count}
					</div>
				)}
				{slidePage.count > 1 && !chatOpen && !fullTextOpen && (
					<>
						<button
							className='slide-arrow left'
							aria-label='Previous slide'
							onClick={(e) => {
								e.stopPropagation();
								scrollSlides(-1);
							}}>
							‹
						</button>
						<button
							className='slide-arrow right'
							aria-label='Next slide'
							onClick={(e) => {
								e.stopPropagation();
								scrollSlides(1);
							}}>
							›
						</button>
					</>
				)}
				{fullTextOpen && !chatOpen && (
					<div className='bill-chat-overlay'>
						<BillFullText
							billId={bill.id}
							fallbackUrl={fullTextUrl}
							onClose={() => setFullTextOpen(false)}
						/>
					</div>
				)}
				{chatOpen && (
					<div className='bill-chat-overlay'>
						<BillChat
							billId={bill.id}
							onPosted={() => setCommentCount((count) => count + 1)}
						/>
					</div>
				)}
			</div>
			<div className='bill-footer'>
				{/* The bottom bar: one button flips between the two sides (it names the side it goes to),
				    then discussion, contact (while the bill is still in Congress — ComButton gates itself)
				    and follow. */}
				<div className='bill-footer-actions'>
					{showTranslation && aiSummary ? (
						<button
							className='bill-flip-toggle'
							onClick={() => setShowTranslation(false)}>
							Full Text
						</button>
					) : (
						<button
							className='bill-flip-toggle'
							onClick={aiSummary ? () => setShowTranslation(true) : handleTranslate}
							disabled={isTranslating}>
							{isTranslating ? 'Summarizing…' : 'Plain English'}
						</button>
					)}
					<b
						className='bill-chat-toggle'
						onClick={() => setChatOpen((open) => !open)}>
						{chatOpen ? '✕ Close' : `💬 ${commentCount}`}
					</b>
					<ComButton
						bill={bill}
						highlight={needs?.message}
					/>
					<FollowButton billId={bill.id} />
				</div>
			</div>{' '}
		</div>
	);
};

export default BillCard;
