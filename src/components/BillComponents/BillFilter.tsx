import { PillSelect } from '../PillSelect';
import { allPolicies } from '../../constants/policy-terms';

/*
 * My Bills filters. Both narrow the same list and can be combined: a policy area
 * (one of Congress.gov's 32) and a legislative subject term typed by the reader.
 * Same row as the hopper's (.search-options > .selectors).
 */
export const BillCollectionFilter = ({
	policy,
	setPolicy,
	term,
	setTerm,
}: {
	policy: string; // '' = every policy area
	setPolicy: (policy: string) => void;
	term: string;
	setTerm: (term: string) => void;
}) => (
	<div className='search-options'>
		<div className='selectors'>
			<PillSelect
				label='Policy area'
				className='pill-select--fit'
				value={policy || 'all'}
				options={[{ value: 'all', label: 'All policy areas' }, ...allPolicies.map((p) => ({ value: p, label: p }))]}
				onChange={(value) => setPolicy(value === 'all' ? '' : value)}
			/>
			<input
				type='text'
				className='pill-input'
				value={term}
				aria-label='Legislative subject term'
				placeholder='Search by legislative term'
				onChange={(e) => setTerm(e.target.value)}
			/>
		</div>
		<a
			className='search-options_help'
			href='https://www.congress.gov/advanced-search/legislative-subject-terms?congresses%5B%5D=119'
			target='_blank'
			rel='noopener noreferrer'>
			List of Acceptable Terms
		</a>
	</div>
);
