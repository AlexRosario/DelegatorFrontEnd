import { useDisplayBills } from '../../providers/BillProvider';

type BillStatusProps = {
	searchType?: 'bill-number' | 'hopper';
};

export const BillStatus: React.FC<BillStatusProps> = ({ searchType }) => {
	const { billsToDisplay, billSubject, currentIndex, activeBillTab, filteredBills } = useDisplayBills();

	const noDiscoverBillsToDisplay = activeBillTab === 'discover-bills' && billsToDisplay.length === 0;
	const noVotedBillsToDisplay = activeBillTab === 'voted-bills' && billsToDisplay.length === 0;
	const billSubjectIsEmpty = billSubject !== '' && activeBillTab === 'voted-bills' && billsToDisplay.length === 0;
	const discoverBillsIsPopulated = activeBillTab === 'discover-bills' && billsToDisplay.length !== 0;

	return (
		<div className='bills-status'>
			{noDiscoverBillsToDisplay && <div className='animate-text'>Loading...</div>}
			{noVotedBillsToDisplay && <div>No Bills in Collection</div>}
			{billSubjectIsEmpty && <div>Couldn't fulfill request at this time</div>}
			{discoverBillsIsPopulated && searchType == 'hopper' && (
				<span>{`${filteredBills.length == 0 ? 0 : currentIndex + 1} of ${filteredBills.length}`}</span>
			)}
		</div>
	);
};
