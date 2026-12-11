import { useState } from 'react';
import { useDisplayBills } from '../../providers/BillProvider';
import Carousel from './Carousel';
import { allPolicies } from '../../constants/policy-terms';
import { BillStatus } from './BillStatus';
import { BillCollectionFilter } from './BillFilter';

const devMode = import.meta.env.DEV;

// My Bills: the bills the reader voted on, one row per policy area.
export const BillCollection = () => {
	const { billsToDisplay } = useDisplayBills();
	const [policy, setPolicy] = useState('');
	const [term, setTerm] = useState('');

	const needle = term.trim().toLowerCase();
	const bills = needle
		? billsToDisplay.filter((bill) =>
				bill.subjects?.legislativeSubjects?.some((s: { name: string }) => s.name.toLowerCase().startsWith(needle)),
			)
		: billsToDisplay;

	const rows = (policy ? [policy] : allPolicies)
		.map((p) => ({ name: p, bills: bills.filter((bill) => bill.policyArea?.name === p) }))
		.filter((row) => row.bills.length > 0);
	const otherBills = policy
		? []
		: bills.filter((bill) => !allPolicies.some((p) => p.toLowerCase() === bill.policyArea?.name.toLowerCase()));

	return (
		<>
			<BillCollectionFilter
				policy={policy}
				setPolicy={setPolicy}
				term={term}
				setTerm={setTerm}
			/>
			{devMode && <BillStatus />}

			<div className='bill-collection'>
				<div className='policy-container'>
					{rows.map((row) => (
						<div
							key={row.name}
							className='policy-row'>
							<b>{`${row.name} (${row.bills.length}):`}</b>
							<div className='policy-row-bills'>
								<Carousel bills={row.bills} />
							</div>
						</div>
					))}
					{otherBills.length > 0 && (
						<>
							<b>Other Bills:</b>
							<Carousel bills={otherBills} />
						</>
					)}
					{rows.length === 0 && otherBills.length === 0 && billsToDisplay.length > 0 && (
						<p>No bills match these filters.</p>
					)}
				</div>
			</div>
		</>
	);
};
