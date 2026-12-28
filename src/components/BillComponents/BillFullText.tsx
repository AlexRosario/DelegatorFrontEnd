import { useEffect, useState } from 'react';
import { Requests } from '../../api';
import type { BillText } from '../../types';

// Some bills run to several MB (the NDAA is 3.6 MB); rendering all of it at once can freeze the card.
const PREVIEW_CHARS = 50_000;

// govinfo's version codes, for the line above the text.
const VERSION_LABELS: Record<string, string> = {
	ih: 'Introduced in the House',
	is: 'Introduced in the Senate',
	rh: 'Reported in the House',
	rs: 'Reported in the Senate',
	rfh: 'Referred in the House',
	rfs: 'Referred in the Senate',
	pcs: 'Placed on the Senate calendar',
	pch: 'Placed on the House calendar',
	eh: 'Passed the House',
	es: 'Passed the Senate',
	eah: 'House amendment to the Senate version',
	eas: 'Senate amendment to the House version',
	ath: 'Agreed to by the House',
	ats: 'Agreed to by the Senate',
	enr: 'Enrolled: passed both chambers',
};

// govinfo's text is laid out for print: a header ("[Congressional Bills 119th Congress]", "<DOC>"),
// long runs of blank lines, and hard line breaks at about 70 characters, which wrap raggedly in a
// narrow card. Drop the header, then rejoin each paragraph's lines so the text flows to the card's
// width, keeping the paragraph's first-line indent (it shows the section/subsection nesting).
const tidy = (raw: string) =>
	raw
		.replace(/^[\s\S]*?<DOC>\s*/, '')
		.replace(/\s*<\/DOC>\s*$/, '')
		.replace(/_{10,}/g, '') // print rules (a row of underscores) wrap badly in a narrow card
		.split(/\n[ \t]*\n\s*/)
		.map((para) => {
			const indent = para.match(/^[ \t]*/)?.[0] ?? '';
			return indent + para.trim().replace(/\s*\n\s*/g, ' ');
		})
		.filter((para) => para.trim())
		.join('\n\n');

/** The bill's full text, over the card. Fetched when opened; the backend saves it on first request. */
export const BillFullText = ({
	billId,
	fallbackUrl,
	onClose,
}: {
	billId: string;
	fallbackUrl: string | null;
	onClose: () => void;
}) => {
	const [state, setState] = useState<'loading' | 'ready' | 'none' | 'error'>('loading');
	const [doc, setDoc] = useState<BillText | null>(null);
	const [showAll, setShowAll] = useState(false);

	useEffect(() => {
		const controller = new AbortController();
		Requests.getBillText(billId, controller.signal)
			.then((found) => {
				setDoc(found && { ...found, text: tidy(found.text) });
				setState(found ? 'ready' : 'none');
			})
			.catch((err) => {
				if (controller.signal.aborted) return;
				console.error(err);
				setState('error');
			});
		return () => controller.abort();
	}, [billId]);

	const long = !!doc && doc.text.length > PREVIEW_CHARS;
	const text = doc ? (long && !showAll ? doc.text.slice(0, PREVIEW_CHARS) : doc.text) : '';
	const elsewhere = fallbackUrl && (
		<a
			href={fallbackUrl}
			target='_blank'
			rel='noreferrer'>
			Open on congress.gov ↗
		</a>
	);

	return (
		<div className='bill-fulltext'>
			<div className='bill-fulltext_head'>
				<b>{doc ? (VERSION_LABELS[doc.version] ?? `Version: ${doc.version.toUpperCase()}`) : 'Full text'}</b>
				<button
					type='button'
					aria-label='Close full text'
					onClick={onClose}>
					✕
				</button>
			</div>
			{state === 'loading' && <p className='bill-fulltext_note'>Loading the full text…</p>}
			{state === 'none' && (
				<p className='bill-fulltext_note'>There's no published text for this bill yet. {elsewhere}</p>
			)}
			{state === 'error' && (
				<p className='bill-fulltext_note'>The full text couldn't be loaded right now. {elsewhere}</p>
			)}
			{state === 'ready' && (
				<div className='bill-fulltext_body'>
					<pre>{text}</pre>
					{long && (
						<button
							type='button'
							className='bill-fulltext_more'
							onClick={() => setShowAll((all) => !all)}>
							{showAll ? 'Show less' : `Show all (${Math.round(doc!.text.length / 1000).toLocaleString()}K characters)`}
						</button>
					)}
				</div>
			)}
		</div>
	);
};
