import { useEffect, useState } from 'react';
import BillCard from './BillCard';
import { searchForBill, Requests } from '../../api';
import type { Bill } from '../../types';
import { useDisplayBills } from '../../providers/BillProvider';
import { BillFeed } from './BillFeed';
import { RepStrip } from '../RepComponents/RepStrip';
import { PillSelect } from '../PillSelect';
import { BILL_FACETS, BILL_SORTS, facetCount, type BillFacetCounts, type BillSort } from '../../constants/billFacets';

export const BillDiscover = () => {
	const [searchedBill, setSearchedBill] = useState<Bill | null>(null);
	const [billNumber, setBillNumber] = useState('');
	const [billType, setBillType] = useState('hr');
	const billTypeArray = ['hr', 's', 'hjres', 'sjres', 'hconres', 'sconres', 'hres', 'sres'];
	const isNumeric = (billNumber: string) => {
		return /^\d+$/.test(billNumber) && billNumber.length > 0;
	};
	const { congress, billFilter, setBillFilter, setCurrentIndex, searchType, billSort, setBillSort } = useDisplayBills();

	// Server truth about facet sizes: label counts in the menu and hide facets
	// with nothing in them. Menu still works (uncounted) if the fetch fails.
	const [facetCounts, setFacetCounts] = useState<BillFacetCounts | null>(null);
	useEffect(() => {
		Requests.getBillFacets(congress)
			.then(setFacetCounts)
			.catch((err) => console.error('Facet counts unavailable:', err));
	}, [congress]);

	// A facet shows if we don't know its size yet, it has bills, or it's the default.
	const visibleFacets = BILL_FACETS.filter((facet) => {
		const count = facetCount(facet, facetCounts);
		return count === null || count > 0 || facet.label === 'All Bills';
	});
	const ungrouped = visibleFacets.filter((facet) => !facet.group);
	const stageGroup = visibleFacets.filter((facet) => facet.group === 'By stage');
	const optionLabel = (facet: (typeof BILL_FACETS)[number]) => {
		const count = facetCount(facet, facetCounts);
		return count === null ? facet.label : `${facet.label} (${count})`;
	};

	const renderDiscoverBills = () => {
		const billNumberNotBlank = billNumber !== '';

		if (searchType === 'hopper') {
			return <BillFeed />;
		}

		if (searchedBill && billNumberNotBlank) {
			return (
				<BillCard
					key={searchedBill.id}
					bill={searchedBill}
					className='searched-bill'
				/>
			);
		}

		if (!isNumeric(billNumber) && billNumberNotBlank) {
			return <h2>{billNumber} is not a valid number</h2>;
		}

		if (billNumberNotBlank && searchedBill === null) {
			return <h2>No Bill found</h2>;
		}

		return <h2>Search for bill by number</h2>;
	};

	useEffect(() => {
		const controller = new AbortController();

		const fetchBill = async () => {
			if (isNumeric(billNumber)) {
				const bill = await searchForBill(billType, billNumber, controller.signal);
				setSearchedBill(bill);
				if (!bill) {
					setSearchedBill(null);
				}
			}
		};

		const debounceFetch = setTimeout(fetchBill, 500);

		return () => {
			clearTimeout(debounceFetch);
			controller.abort();
		};
	}, [billNumber, billType]);

	return (
		<div className='bill-discover'>
			<RepStrip />
			{/* Hopper vs Bill Number is chosen in the sidebar now — this area only
			    hosts the active mode's controls. */}
			<div className='search-options'>
				<div className='selectors'>
					{searchType === 'bill-number' && (
						<div className='bill-number'>
							<div className='bill-type-selector'>
								<PillSelect
									label='Bill type'
									className='pill-select--compact'
									value={billType}
									options={billTypeArray.map((type) => ({ value: type, label: type }))}
									onChange={setBillType}
								/>
							</div>
							<div className='bill-type-selector'>
								<input
									type='text'
									placeholder='Search for bills by number'
									onChange={(e) => {
										if (e.target.value === '') {
											setSearchedBill(null);
										}
										return setBillNumber(e.target.value);
									}}
								/>
							</div>
						</div>
					)}{' '}
					{/* Custom dropdowns: their lists always open directly under the pill. */}
					{searchType == 'hopper' && (
						<PillSelect
							label='Filter bills'
							value={billFilter}
							options={[
								...ungrouped.map((facet) => ({ value: facet.label, label: optionLabel(facet) })),
								...stageGroup.map((facet) => ({ value: facet.label, label: optionLabel(facet), group: 'By stage' })),
							]}
							onChange={(label) => {
								setCurrentIndex(0);
								setBillFilter(label);
							}}
						/>
					)}
					{/* What's new by default; bills that moved show on What's Moving. */}
					{searchType == 'hopper' && (
						<PillSelect
							label='Sort bills'
							value={billSort}
							options={BILL_SORTS.map(([value, label]) => ({ value, label }))}
							onChange={(sort) => setBillSort(sort as BillSort)}
						/>
					)}
				</div>
			</div>

			{renderDiscoverBills()}
		</div>
	);
};
export default BillDiscover;
