import { useEffect, useState } from 'react';
import { Requests } from '../../api';
import type { Bill, TextMatch } from '../../types';
import type { BillSort } from '../../constants/billFacets';
import { BillCard } from './BillCard';

const PAGE_SIZE = 20;
const MIN_LENGTH = 2; // the backend rejects shorter searches
export type WordSort = BillSort | 'relevance';

type Results = { query: string; bills: Bill[]; total: number } | { query: string; failed: true };

// A backend that predates ?text= ignores it and answers with every bill, without textMatch on them. Seen
// once, fall back to ?subject= (titles, summaries, subjects) for the rest of the visit.
let fullTextSupported = true;

const fetchPage = async (congress: string | number, query: string, sort: WordSort, offset: number) => {
	if (fullTextSupported) {
		const page = await Requests.getBillsFromDb({ congress, offset, limit: PAGE_SIZE, text: query, sort });
		const bills = (page?.bills ?? []) as Bill[];
		if (bills.length === 0 || 'textMatch' in bills[0]) return page;
		fullTextSupported = false;
	}
	return Requests.getBillsFromDb({
		congress,
		offset,
		limit: PAGE_SIZE,
		// ?subject= takes plain words: drop quote marks and -exclusions rather than search for them.
		subject: query
			.replace(/"/g, '')
			.replace(/(^|\s)-\S+/g, ' ')
			.trim()
			.slice(0, 60),
		sort: sort === 'relevance' ? undefined : sort,
	});
};

// The clerk's ____ rules between a bill's title and its body read as noise in a snippet. Tidied only in the
// unmarked pieces, after the marks are cut out, so their offsets still line up.
const tidy = (text: string) => text.replace(/_{3,}/g, ' · ').replace(/\s{2,}/g, ' ');

/** The passage of bill text where the words appear, matched words in bold. Plain text only, never HTML. */
const TextSnippet = ({ match }: { match: TextMatch }) => {
	const parts: (string | { mark: string })[] = [];
	let at = 0;
	for (const [start, length] of [...match.marks].sort((a, b) => a[0] - b[0])) {
		if (start < at) continue;
		parts.push(match.snippet.slice(at, start), { mark: match.snippet.slice(start, start + length) });
		at = start + length;
	}
	parts.push(match.snippet.slice(at));
	return (
		<p className='text-match'>
			<span className='text-match_label'>In the bill text: </span>…
			{parts.map((part, i) => (typeof part === 'string' ? tidy(part) : <mark key={i}>{part.mark}</mark>))}…
		</p>
	);
};

/*
 * Bills that mention the words in their titles, summaries, subjects or full text, best matches first by
 * default. Quoted phrases and -exclusions work ("clean water" -lead). When the words are in the bill text,
 * the passage shows above the card.
 */
export const BillWordSearch = ({
	congress,
	words,
	sort,
}: {
	congress: string | number;
	words: string;
	sort: WordSort;
}) => {
	const query = words.trim().replace(/\s+/g, ' ').slice(0, 200);
	const [results, setResults] = useState<Results | null>(null);
	const [loadingMore, setLoadingMore] = useState(false);

	useEffect(() => {
		if (query.length < MIN_LENGTH) return;
		let current = true;
		const timer = setTimeout(async () => {
			const page = await fetchPage(congress, query, sort, 0);
			if (!current) return;
			// getBillsFromDb answers a failure with no total.
			setResults(
				typeof page?.total === 'number'
					? { query, bills: (page.bills ?? []) as Bill[], total: page.total }
					: { query, failed: true },
			);
		}, 400);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [congress, query, sort]);

	const showMore = async () => {
		if (!results || 'failed' in results) return;
		setLoadingMore(true);
		const page = await fetchPage(congress, results.query, sort, results.bills.length);
		setLoadingMore(false);
		const incoming = (page?.bills ?? []) as Bill[];
		setResults((prev) => {
			if (!prev || 'failed' in prev || prev.query !== results.query) return prev;
			const seen = new Set(prev.bills.map((bill) => bill.id));
			return { ...prev, bills: [...prev.bills, ...incoming.filter((bill) => !seen.has(bill.id))] };
		});
	};

	if (query.length < MIN_LENGTH) {
		return (
			<p className='feed-empty-note'>
				Search bills by what they say, like “veterans housing”. Use quotes for an exact phrase, and a minus sign to
				leave a word out: “clean water” -lead
			</p>
		);
	}
	// Still showing the last results while new words are typed would mismatch the box, so wait instead.
	if (!results || results.query !== query) return <p className='feed-empty-note'>Searching…</p>;
	if ('failed' in results) return <p className='feed-empty-note'>Search is unavailable right now.</p>;
	if (results.total === 0) return <p className='feed-empty-note'>No bills mention {query}.</p>;

	return (
		<div
			id='bill-container'
			className='bill-feed'>
			<p
				className='feed-empty-note'
				aria-live='polite'>
				{results.total.toLocaleString()} bill{results.total === 1 ? '' : 's'} mention {query}
			</p>
			{results.bills.map((bill) => (
				<div
					className='word-result'
					key={bill.id}>
					{bill.textMatch && <TextSnippet match={bill.textMatch} />}
					<BillCard bill={bill} />
				</div>
			))}
			{results.bills.length < results.total && (
				<button
					type='button'
					className='show-more-button'
					disabled={loadingMore}
					onClick={showMore}>
					{loadingMore ? 'Loading…' : 'Show more bills'}
				</button>
			)}
		</div>
	);
};
