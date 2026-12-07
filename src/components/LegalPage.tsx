import { Fragment, useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/*
 * Renders the Privacy Policy and Terms of Service from plain markdown in
 * src/content/. The source of truth is the team's editable docs: to update a
 * page, export the doc as markdown and paste it in (drop the byline, any
 * "Draft" note and the open-questions section). Only the markdown those docs
 * use is supported: # and ## headings, paragraphs, "- " lists, pipe tables and
 * **bold**. Email addresses become mailto links. No HTML is ever injected.
 */

const EMAIL = /([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;

const linkEmails = (text: string, keyBase: string): ReactNode[] =>
	text.split(EMAIL).map((part, i) =>
		i % 2 === 1 ? (
			<a
				key={`${keyBase}-e${i}`}
				href={`mailto:${part}`}>
				{part}
			</a>
		) : (
			<Fragment key={`${keyBase}-t${i}`}>{part}</Fragment>
		)
	);

const inline = (text: string, keyBase: string): ReactNode[] =>
	text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
		i % 2 === 1 ? <strong key={`${keyBase}-b${i}`}>{linkEmails(part, `${keyBase}-b${i}`)}</strong> : linkEmails(part, `${keyBase}-p${i}`)
	);

const splitRow = (line: string) =>
	line
		.trim()
		.replace(/^\||\|$/g, '')
		.split('|')
		.map((cell) => cell.trim());

const renderMarkdown = (source: string): ReactNode[] => {
	const lines = source.replace(/\r\n/g, '\n').split('\n');
	const blocks: ReactNode[] = [];
	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		const key = `b${i}`;
		if (!line.trim()) {
			i++;
		} else if (line.startsWith('## ')) {
			blocks.push(<h2 key={key}>{inline(line.slice(3), key)}</h2>);
			i++;
		} else if (line.startsWith('# ')) {
			blocks.push(<h1 key={key}>{inline(line.slice(2), key)}</h1>);
			i++;
		} else if (line.trim().startsWith('|')) {
			const rows: string[][] = [];
			while (i < lines.length && lines[i].trim().startsWith('|')) {
				const cells = splitRow(lines[i]);
				if (!cells.every((cell) => /^:?-{3,}:?$/.test(cell))) rows.push(cells);
				i++;
			}
			const [head, ...body] = rows;
			blocks.push(
				<div
					className='legal-table-wrap'
					key={key}>
					<table>
						<thead>
							<tr>
								{head.map((cell, c) => (
									<th key={c}>{inline(cell, `${key}-h${c}`)}</th>
								))}
							</tr>
						</thead>
						<tbody>
							{body.map((row, r) => (
								<tr key={r}>
									{row.map((cell, c) => (
										<td key={c}>{inline(cell, `${key}-${r}-${c}`)}</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			);
		} else if (line.startsWith('- ')) {
			const items: string[] = [];
			while (i < lines.length && lines[i].startsWith('- ')) {
				items.push(lines[i].slice(2));
				i++;
			}
			blocks.push(
				<ul key={key}>
					{items.map((item, n) => (
						<li key={n}>{inline(item, `${key}-${n}`)}</li>
					))}
				</ul>
			);
		} else {
			const para: string[] = [];
			while (i < lines.length && lines[i].trim() && !/^(#|\||- )/.test(lines[i])) {
				para.push(lines[i].trim());
				i++;
			}
			blocks.push(<p key={key}>{inline(para.join(' '), key)}</p>);
		}
	}
	return blocks;
};

export const LegalPage = ({ source, updated, title }: { source: string; updated: string; title: string }) => {
	useEffect(() => {
		document.title = `${title} — Delegator`;
		window.scrollTo(0, 0);
	}, [title]);

	const [heading, ...rest] = renderMarkdown(source);
	return (
		<main className='legal-page'>
			<Link
				to='/'
				className='legal-back'>
				← Back to Delegator
			</Link>
			<article>
				{heading}
				<p className='legal-updated'>Last updated {updated}</p>
				{rest}
			</article>
		</main>
	);
};
