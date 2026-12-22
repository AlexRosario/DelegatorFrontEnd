import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';

/*
 * Shows a share image before anything leaves the device, then hands it to the phone's share sheet
 * (Web Share with files) or saves it as a PNG where that isn't available.
 */
export const SharePreview = ({
	title,
	fileName,
	make,
	onClose,
}: {
	title: string;
	fileName: string;
	make: () => Promise<Blob>;
	onClose: () => void;
}) => {
	const [blob, setBlob] = useState<Blob | null>(null);
	const [url, setUrl] = useState<string | null>(null);
	const [failed, setFailed] = useState(false);
	const closeRef = useRef<HTMLButtonElement | null>(null);
	const makeRef = useRef(make);
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;

	// Draw once, on open; the latest callbacks are read through refs so re-renders don't redraw.
	useEffect(() => {
		let objectUrl: string | null = null;
		let active = true;
		makeRef
			.current()
			.then((made) => {
				if (!active) return;
				objectUrl = URL.createObjectURL(made);
				setBlob(made);
				setUrl(objectUrl);
			})
			.catch((err) => {
				console.error(err);
				if (active) setFailed(true);
			});
		closeRef.current?.focus();
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
		window.addEventListener('keydown', onKey);
		return () => {
			active = false;
			if (objectUrl) URL.revokeObjectURL(objectUrl);
			window.removeEventListener('keydown', onKey);
		};
	}, []);

	const file = blob ? new File([blob], fileName, { type: 'image/png' }) : null;
	const canShareFile = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

	const share = async () => {
		if (!file) return;
		try {
			await navigator.share({ files: [file], title, text: 'From my Delegator dashboard · delegatorus.org' });
		} catch (err) {
			// Closing the share sheet is not an error worth a toast.
			if ((err as DOMException)?.name !== 'AbortError') {
				console.error(err);
				toast.error("Couldn't open sharing. Try saving the image instead.");
			}
		}
	};

	const save = () => {
		if (!url) return;
		const a = document.createElement('a');
		a.href = url;
		a.download = fileName;
		a.click();
	};

	return createPortal(
		<div
			className='rep-modal-backdrop'
			onClick={onClose}>
			<section
				className='dash-share'
				role='dialog'
				aria-modal='true'
				aria-label={title}
				onClick={(e) => e.stopPropagation()}>
				<div className='dash-share_head'>
					<h2>{title}</h2>
					<button
						ref={closeRef}
						type='button'
						className='dash-add'
						aria-label='Close'
						onClick={onClose}>
						✕
					</button>
				</div>
				{failed ? (
					<p className='dash-empty'>This image couldn't be made in this browser.</p>
				) : url ? (
					<img
						className='dash-share_image'
						src={url}
						alt={`Preview: ${title}`}
					/>
				) : (
					<p className='dash-empty'>Making your image…</p>
				)}
				<p className='dash-share_note'>
					Only what's in this picture is shared. Nothing is posted until you pick where it goes.
				</p>
				<div className='dash-share_actions'>
					{canShareFile && (
						<button
							type='button'
							className='feed-cta feed-cta--primary'
							onClick={share}>
							Share
						</button>
					)}
					<button
						type='button'
						className={`feed-cta${canShareFile ? '' : ' feed-cta--primary'}`}
						disabled={!url}
						onClick={save}>
						Save image
					</button>
				</div>
			</section>
		</div>,
		document.body,
	);
};
