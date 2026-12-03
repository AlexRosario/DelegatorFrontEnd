import type { AiSummary } from '../../types';

// Version codes from govinfo; anything unlisted falls back to no qualifier.
const TEXT_VERSION_LABELS: Record<string, string> = {
	ih: 'introduced',
	is: 'introduced',
	rh: 'reported',
	rs: 'reported',
	rfs: 'referred',
	rfh: 'referred',
	eh: 'House-passed',
	es: 'Senate-passed',
	eas: 'amended',
	eah: 'amended',
	enr: 'enrolled',
};

/**
 * One structured AI summary, rendered the same way on the card face (when a bill
 * has no CRS summary) and on the "Plain English" back face. Always labeled as
 * AI-generated so it's never mistaken for the official CRS summary.
 */
export const AiSummaryView = ({ summary }: { summary: AiSummary }) => {
	const version = summary.textVersion ? TEXT_VERSION_LABELS[summary.textVersion] : undefined;
	return (
		<div className='ai-summary'>
			<p className='ai-summary-label'>
				AI summary of the {version ? `${version} ` : ''}bill text · not the official CRS summary
			</p>
			{summary.headline && <h4 className='ai-summary-headline'>{summary.headline}</h4>}
			{summary.whatItDoes && <p>{summary.whatItDoes}</p>}
			{summary.whoItAffects?.length > 0 && (
				<>
					<h5>Who it affects</h5>
					<ul>
						{summary.whoItAffects.map((who) => (
							<li key={who}>{who}</li>
						))}
					</ul>
				</>
			)}
			{summary.keyChanges?.length > 0 && (
				<>
					<h5>Key changes</h5>
					<ul>
						{summary.keyChanges.map((change) => (
							<li key={change}>{change}</li>
						))}
					</ul>
				</>
			)}
		</div>
	);
};
