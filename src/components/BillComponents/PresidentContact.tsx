import { useState } from 'react';
import type { Bill } from '../../types';
import { Requests } from '../../api';
import { markContacted, PRESIDENT } from '../../hooks/useContacts';

/*
 * "Tell the President": shown in the contact window while a bill is before the
 * President. The White House has no API or delivery system like Congress's, so
 * this is guided: draft, copy, then paste into the White House form or call the
 * comment line. Spec: "Actionable bills, and Tell the President".
 * Verify both against whitehouse.gov before launch.
 */
const WHITE_HOUSE_FORM_URL = 'https://www.whitehouse.gov/contact/';
const WHITE_HOUSE_COMMENT_LINE = '(202) 456-1111';
const COMMENT_LINE_TEL = 'tel:+12024561111';
const FORM_LIMIT = 4000; // the form's character limit

const billLabel = (bill: Bill) => `${bill.type.toUpperCase()} ${bill.number}`;

const draftForPresident = (bill: Bill, stance?: 'Yes' | 'No') => {
	const title = bill.title.length > 120 ? bill.title.slice(0, 117) + '…' : bill.title;
	const ask =
		stance === 'Yes'
			? 'I support this bill and urge you to sign it into law.'
			: stance === 'No'
				? 'I oppose this bill and urge you to veto it.'
				: 'I urge you to weigh the views of the people it affects before you sign or veto it.';
	return `To the President of the United States:

I am writing about ${billLabel(bill)}, "${title}", which has passed both chambers of Congress and is now before you.

${ask}

These are the issues in this bill that matter to me:
- [describe what you care about]

Respectfully,
[Your name]
[City, State]`;
};

// A few lines to read if the reader calls instead of writing.
const callScript = (bill: Bill, stance?: 'Yes' | 'No') =>
	`"Hi, my name is [your name] and I'm calling from [city, state] about ${billLabel(bill)}. ${
		stance === 'Yes'
			? 'I support it and urge the President to sign it.'
			: stance === 'No'
				? 'I oppose it and urge the President to veto it.'
				: "I'd like the President to know my view on it: [your view]."
	} Thank you."`;

export const PresidentContact = ({ bill, stance }: { bill: Bill; stance?: 'Yes' | 'No' }) => {
	const [draftOpen, setDraftOpen] = useState(false);
	const [draft, setDraft] = useState('');
	const [copied, setCopied] = useState(false);
	const [showScript, setShowScript] = useState(false);

	const toggleDraft = () => {
		setCopied(false);
		if (!draftOpen) setDraft(draftForPresident(bill, stance));
		setDraftOpen(!draftOpen);
	};

	// Copying the draft or tapping the comment line is the moment of intent, as with members. Marked here
	// at once so Pending Actions clears this visit even before the backend records it.
	const noteContact = () => {
		markContacted(bill.id, PRESIDENT);
		Requests.recordPresidentContact(bill.id).catch((err) =>
			console.warn('President contact not recorded:', err instanceof Error ? err.message : err),
		);
	};

	const copyAndOpen = async () => {
		noteContact();
		try {
			await navigator.clipboard.writeText(draft);
			setCopied(true);
			setTimeout(() => setCopied(false), 2500);
		} catch {
			// Clipboard blocked: the reader can still select the text and copy it.
			console.error('Clipboard unavailable. Select the text and copy it manually.');
		}
		window.open(WHITE_HOUSE_FORM_URL, '_blank', 'noopener,noreferrer');
	};

	return (
		<div className='contact-chamber'>
			<h5 className='contact-chamber-title'>The President</h5>
			<p className='contact-chamber-note'>
				This bill is waiting for the President to sign or veto it. The White House takes messages through its website
				form and a comment line; Delegator can draft yours, but you send it.
			</p>
			<div className='contact-member-block'>
				<div className='contact-member'>
					<div className='contact-member-info'>
						<b>The White House</b>
						<span className='contact-member-party'>Office of Presidential Correspondence</span>
					</div>
					<div className='contact-member-actions'>
						<a
							href={COMMENT_LINE_TEL}
							onClick={noteContact}>
							📞 {WHITE_HOUSE_COMMENT_LINE}
						</a>
						<button
							type='button'
							className='contact-email-button'
							onClick={() => setShowScript(!showScript)}>
							{showScript ? 'Hide script' : 'Call script'}
						</button>
						<button
							type='button'
							className='contact-email-button'
							onClick={toggleDraft}>
							{draftOpen ? 'Hide draft' : '✉️ Draft message'}
						</button>
					</div>
				</div>

				{showScript && <p className='contact-draft-hint contact-call-script'>{callScript(bill, stance)}</p>}

				{draftOpen && (
					<div className='contact-draft'>
						<textarea
							value={draft}
							rows={9}
							maxLength={FORM_LIMIT}
							onChange={(e) => setDraft(e.target.value)}
						/>
						<div className='contact-draft-actions'>
							<button
								type='button'
								onClick={copyAndOpen}>
								{copied ? '✓ Copied' : 'Copy and open the White House form'}
							</button>
							<span className='contact-draft-hint'>
								Paste it into the form's message box. {draft.length.toLocaleString()} of {FORM_LIMIT.toLocaleString()}{' '}
								characters.
							</span>
						</div>
					</div>
				)}
			</div>
		</div>
	);
};
