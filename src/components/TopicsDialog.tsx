import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Requests } from '../api';
import type { Topic } from '../types';

// Fired after topics are saved, so an open What's Moving list can reload in the new order.
export const TOPICS_SAVED_EVENT = 'delegator:topics-saved';

/*
 * Settings → Your topics: the policy areas a signed-in reader follows. On
 * What's Moving, matching bills come first within their stage; they never jump
 * a stage, and Trending ignores topics. Topics are private to the reader.
 * Spec: "Personal preferences" (Topic picker).
 */
export const TopicsDialog = ({ onClose }: { onClose: () => void }) => {
	const [all, setAll] = useState<Topic[] | null>(null);
	const [chosen, setChosen] = useState<Set<string>>(new Set());
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		Promise.all([Requests.getTopics(), Requests.getMyTopics()])
			.then(([{ topics }, mine]) => {
				setAll(topics);
				setChosen(new Set(mine));
			})
			.catch((err) => {
				console.error(err);
				toast.error("Your topics couldn't be loaded.");
				onClose();
			});
	}, [onClose]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && !saving) onClose();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [saving, onClose]);

	const toggle = (name: string) =>
		setChosen((prev) => {
			const next = new Set(prev);
			if (next.has(name)) next.delete(name);
			else next.add(name);
			return next;
		});

	const save = async () => {
		setSaving(true);
		try {
			await Requests.setMyTopics([...chosen]);
			window.dispatchEvent(new Event(TOPICS_SAVED_EVENT));
			toast.success('Your topics are saved.');
			onClose();
		} catch (err) {
			console.error(err);
			toast.error("Your topics couldn't be saved. Try again.");
			setSaving(false);
		}
	};

	return (
		<div
			className='modal-backdrop'
			onClick={() => !saving && onClose()}>
			<div
				className='topics-dialog'
				role='dialog'
				aria-modal='true'
				aria-labelledby='topics-dialog-title'
				onClick={(e) => e.stopPropagation()}>
				<h3 id='topics-dialog-title'>Your topics</h3>
				<p>
					Pick the issues you care about. On What's Moving, bills in these topics come first within each stage. Only you
					can see your topics.
				</p>

				{all === null ? (
					<p>Loading topics…</p>
				) : (
					<div
						className='topics-dialog_chips'
						role='group'
						aria-label='Policy areas'>
						{all.map((t) => (
							<button
								key={t.name}
								type='button'
								className={`topics-chip${chosen.has(t.name) ? ' is-active' : ''}`}
								aria-pressed={chosen.has(t.name)}
								onClick={() => toggle(t.name)}>
								{t.name} <span className='topics-chip_count'>{t.billCount.toLocaleString()}</span>
							</button>
						))}
					</div>
				)}

				<div className='delete-account-actions'>
					<button
						type='button'
						className='delete-account-cancel'
						onClick={onClose}
						disabled={saving}>
						Cancel
					</button>
					<button
						type='button'
						className='topics-dialog_save'
						onClick={save}
						disabled={saving || all === null}>
						{saving ? 'Saving…' : 'Save topics'}
					</button>
				</div>
			</div>
		</div>
	);
};
