import {
	faMagnifyingGlass,
	faLandmarkDome,
	faCheckToSlot,
	faClockRotateLeft,
	faMapLocationDot,
	faListCheck,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useScreenInfo } from '../../providers/ScreenProvider';
import { useDisplayBills } from '../../providers/BillProvider';
import { useDisplayMember } from '../../providers/MemberProvider';
import type { PastView } from '../../providers/MemberProvider';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';

/**
 * Flat navigation — no parent categories, no hover submenus. Each item IS a
 * destination, so the same list works as the desktop sidebar and the mobile
 * bottom bar with no per-breakpoint mounting logic. The list is scoped to the
 * current screen (bills vs. reps); the header nav switches between screens.
 */
export const SideBar = ({ scrolled }: { scrolled: boolean }) => {
	const { screenSelect } = useScreenInfo();
	const { activeBillTab, setActiveBillTab, searchType, setSearchType } = useDisplayBills();
	const { pastView, setPastView, repQuery, setRepQuery } = useDisplayMember();

	const billItems = [
		{
			label: 'Hopper',
			icon: faLandmarkDome,
			active: activeBillTab === 'discover-bills' && searchType === 'hopper',
			select: () => {
				setActiveBillTab('discover-bills');
				setSearchType('hopper');
			},
		},
		{
			label: 'My Bills',
			icon: faCheckToSlot,
			active: activeBillTab === 'voted-bills',
			select: () => setActiveBillTab('voted-bills'),
		},
		{
			label: 'Pending Actions',
			icon: faListCheck,
			active: activeBillTab === 'pending-actions',
			select: () => setActiveBillTab('pending-actions'),
		},
	];

	const billNumberActive = activeBillTab === 'discover-bills' && searchType === 'bill-number';
	const openBillNumber = () => {
		setActiveBillTab('discover-bills');
		setSearchType('bill-number');
	};

	// The chamber filter lives on the reps page itself (RepSection) and applies to these sections too.
	// The two past sections are toggles: turning one on turns the other off, and clicking the active
	// one hides it.
	const pastItem = (label: string, icon: IconDefinition, view: PastView) => ({
		label,
		icon,
		active: pastView === view,
		select: () => setPastView(pastView === view ? 'none' : view),
	});
	const repItems = [
		pastItem('My Past Reps', faClockRotateLeft, 'mine'),
		pastItem('Past District Reps', faMapLocationDot, 'district'),
	];

	const items: {
		label: string;
		icon: IconDefinition;
		active: boolean;
		select: () => void;
	}[] = screenSelect === 'reps' ? repItems : billItems;

	// Search gets its own bubble: on phones it floats to the right of the bottom bar, on desktop it
	// heads the sidebar, the same place on both screens.
	const search =
		screenSelect === 'reps' ? (
			<li className='side-bar_search'>
				<label>
					<FontAwesomeIcon icon={faMagnifyingGlass} />
					<input
						type='search'
						className='pill-input'
						placeholder='Search reps'
						aria-label='Search members of Congress by name, state, or district'
						title='Name, state, or district (e.g. NY-10)'
						value={repQuery}
						onChange={(event) => setRepQuery(event.target.value)}
					/>
				</label>
			</li>
		) : (
			<li
				className={`screenSelect ${billNumberActive ? 'active' : ''}`}
				title='Search bills'
				onClick={openBillNumber}>
				<FontAwesomeIcon icon={faMagnifyingGlass} />
				<span className='side-bar_label'>Search Bills</span>
			</li>
		);

	return (
		<aside className={`side-bar ${scrolled ? 'scrolled' : ''}`}>
			<div className={`side-bar_inner ${scrolled ? 'scrolled' : ''}`}>
				<ul className='side-bar_bubble'>{search}</ul>
				<ul className='side-bar_items'>
					{items.map((item) => (
						<li
							key={item.label}
							className={`screenSelect ${item.active ? 'active' : ''}`}
							title={item.label}
							onClick={item.select}>
							<FontAwesomeIcon icon={item.icon} />
							<span className='side-bar_label'>{item.label}</span>
						</li>
					))}
				</ul>
			</div>
		</aside>
	);
};
