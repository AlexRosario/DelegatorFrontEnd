import { useDisplayBills } from '../../providers/BillProvider';
import { BillCollection } from './BillCollection';
import BillDiscover from './BillDiscover';
import { PendingActions } from './PendingActions';

export const BillSection = () => {
	const { activeBillTab } = useDisplayBills();
	const userString = localStorage.getItem('user');
	const user = userString ? JSON.parse(userString) : null;

	return (
		<section className='bill-section'>
			{/* Discover/My Bills switching lives in the sidebar now. */}
			<div className='bill-container'>
				{activeBillTab === 'discover-bills' ? (
					<BillDiscover />
				) : activeBillTab === 'pending-actions' ? (
					user && <PendingActions />
				) : (
					user && <BillCollection />
				)}
			</div>
		</section>
	);
};
