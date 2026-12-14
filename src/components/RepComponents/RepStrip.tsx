import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HEADER_REPS_SLOT } from '../../constants/layout';
import type { CongressMember } from '../../types';
import { useDisplayMember } from '../../providers/MemberProvider';
import { useAlignment, alignmentColor } from '../../hooks/useAlignment';
import { RepCard } from './RepCard';

/**
 * The ring fills clockwise in proportion to the alignment score and takes the
 * score's threshold color; a full gray ring means "nothing to compare yet".
 */
const RepBubble = ({ member, onOpen }: { member: CongressMember; onOpen: (member: CongressMember) => void }) => {
	const bioguideId = member.bioguideId ?? member.id;
	const chamber = member.area === 'US House' ? 'House' : 'Senate';
	const { score, comparedCount, missedCount } = useAlignment(bioguideId, chamber);

	const ringBackground =
		score === null
			? alignmentColor(null)
			: `conic-gradient(${alignmentColor(score)} ${score}%, var(--track) 0)`;
	const missedNote = missedCount > 0 ? `; missed ${missedCount} vote${missedCount === 1 ? '' : 's'}` : '';
	// The inferred (unrecorded-votes) score is deliberately NOT in the tooltip —
	// it's disclosed by clicking the score on the rep's card.
	const label =
		score === null
			? `${member.name} — no shared roll-call votes yet${missedNote}`
			: `${member.name} — ${Math.round(score)}% aligned across ${comparedCount} shared vote${comparedCount === 1 ? '' : 's'}${missedNote}`;
	const lastName = member.lastName ?? member.name.split(' ').pop();

	return (
		<div
			className='rep-bubble'
			title={label}
			role='button'
			tabIndex={0}
			onClick={() => onOpen(member)}
			onKeyDown={(e) => {
				if (e.key === 'Enter' || e.key === ' ') onOpen(member);
			}}>
			<div
				className='rep-ring'
				style={{ background: ringBackground }}>
				<img
					src={member.photoURL ?? member.depiction?.imageUrl ?? ''}
					alt={member.name}
				/>
			</div>
			<span className='rep-bubble-name'>{lastName}</span>
			<span className='rep-bubble-score'>{score === null ? '—' : `${Math.round(score)}%`}</span>
		</div>
	);
};

// Collapse once the page (or the hopper's own scrolling feed) is this far down; expand near the top.
// The gap between the two is wider than the strip is tall, so the layout shift from collapsing
// can't flip it straight back.
const COLLAPSE_AT = 160;
// How long a bubble takes to travel between the page and the header.
const GLIDE_MS = 700;
const EXPAND_AT = 20;

const useScrolledPastStrip = () => {
	const [collapsed, setCollapsed] = useState(false);
	useEffect(() => {
		const check = () => {
			const feed = document.querySelector('.bill-feed');
			const y = Math.max(window.scrollY, feed?.scrollTop ?? 0);
			setCollapsed((was) => (was ? y > EXPAND_AT : y > COLLAPSE_AT));
		};
		// Capture catches the feed's scroll events too (they don't bubble).
		document.addEventListener('scroll', check, { capture: true, passive: true });
		check();
		return () => document.removeEventListener('scroll', check, { capture: true });
	}, []);
	return collapsed;
};

/**
 * Instagram-stories-style strip of the user's reps, senators first. Clicking a
 * bubble opens that rep's full card in a modal over the feed. Scrolled down,
 * the strip folds away and a compact copy sits in the header (like chat apps'
 * profile bubbles).
 */
export const RepStrip = () => {
	const { senators, houseReps } = useDisplayMember();
	const [openRep, setOpenRep] = useState<CongressMember | null>(null);
	const reps = [...senators, ...houseReps];
	const collapsed = useScrolledPastStrip();
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	useEffect(() => setSlot(document.getElementById(HEADER_REPS_SLOT)), []);
	const pageStripRef = useRef<HTMLDivElement | null>(null);
	const headerStripRef = useRef<HTMLDivElement | null>(null);

	// Each bubble glides between its place in the page and its place in the header (FLIP): the
	// destination copy starts at the source's position and size, then animates into place.
	const wasCollapsed = useRef(collapsed);
	useLayoutEffect(() => {
		const changed = wasCollapsed.current !== collapsed;
		wasCollapsed.current = collapsed;
		const page = pageStripRef.current;
		const header = headerStripRef.current;
		if (!changed || !page || !header || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		if (!collapsed) {
			// Expanding: skip the strip's height transition so its final layout can be measured now.
			page.style.transition = 'none';
			void page.offsetHeight;
			requestAnimationFrame(() => (page.style.transition = ''));
		}
		const [from, to] = collapsed ? [page, header] : [header, page];
		const sources = from.querySelectorAll('.rep-ring');
		const glides = [...to.querySelectorAll<HTMLElement>('.rep-ring')].map((ring, i) => {
			const start = sources[i]?.getBoundingClientRect();
			const end = ring.getBoundingClientRect();
			if (!start || !end.width) return null;
			return ring.animate(
				[
					{
						transformOrigin: 'top left',
						transform: `translate(${start.left - end.left}px, ${start.top - end.top}px) scale(${start.width / end.width})`,
					},
					{ transformOrigin: 'top left', transform: 'none' },
				],
				{ duration: GLIDE_MS, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' },
			);
		});
		if (!collapsed) {
			// The page strip scrolls sideways, which would clip bubbles gliding in from above it.
			page.style.overflow = 'visible';
			Promise.all(glides.map((g) => g?.finished)).finally(() => (page.style.overflow = ''));
		}
	}, [collapsed]);

	// Escape closes the modal.
	useEffect(() => {
		if (!openRep) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setOpenRep(null);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [openRep]);

	if (reps.length === 0) return null;

	return (
		<>
			<div
				ref={pageStripRef}
				className={`rep-strip${collapsed ? ' is-collapsed' : ''}`}
				inert={collapsed}>
				{reps.map((member) => (
					<RepBubble
						key={member.bioguideId ?? member.id}
						member={member}
						onOpen={setOpenRep}
					/>
				))}
			</div>
			{slot &&
				createPortal(
					<div
						ref={headerStripRef}
						className={`rep-strip rep-strip--header${collapsed ? ' is-shown' : ''}`}
						inert={!collapsed}>
						{reps.map((member) => (
							<RepBubble
								key={member.bioguideId ?? member.id}
								member={member}
								onOpen={setOpenRep}
							/>
						))}
					</div>,
					slot,
				)}

			{openRep && (
				<div
					className='rep-modal-backdrop'
					onClick={() => setOpenRep(null)}>
					{/* stopPropagation so clicks inside the card don't dismiss it */}
					<div
						className='rep-modal'
						onClick={(e) => e.stopPropagation()}>
						<button
							className='rep-modal-close'
							aria-label='Close'
							onClick={() => setOpenRep(null)}>
							×
						</button>
						<RepCard member={openRep} />
					</div>
				</div>
			)}
		</>
	);
};
