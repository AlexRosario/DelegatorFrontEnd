import type { WhatsMovingEntry, WhatsMovingResponse, WhatsMovingTab } from '../../types';

/*
 * Sample What's Moving data, shown only in local development while the
 * backend's GET /log returns 404. Never used in production builds.
 */
// YYYY-MM-DD, like the server sends.
const daysAgo = (n: number) => {
	const d = new Date(Date.now() - n * 86_400_000);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Filler rows so the 5-tall scroll box has something to scroll in dev.
const introduced = Array.from({ length: 12 }, (_, i) => ({
	billId: `119-hr-${7000 + i}`,
	title: `Sample Introduced Bill ${i + 1}`,
	headline: null,
	type: 'pending' as const,
	line: `H.R. ${7000 + i} is in the House Committee on Ways and Means.`,
	whyYou: null,
	tags: ['Introduced'],
	action: 'vote' as const,
	eventDate: daysAgo(10 + i),
	score: 0,
}));

// Trending: congress.gov's 10 most-viewed bills, in the source's order.
const trending = [
	['119-hr-2347', 'Bipartisan American Affordability and Jobs Act of 2026', 'message', 'passedOneChamber'],
	['119-s-88', 'Safer Streets Act', 'vote', 'reported'],
	['119-hr-1189', 'National Plan for Epilepsy Act', 'read', undefined],
	['119-hr-4382', "America's Olympic and Paralympic Games Act", 'vote', 'introduced'],
].map(([billId, title, action, tier], i) => ({
	billId: billId as string,
	title: title as string,
	headline: null,
	tier: tier as WhatsMovingEntry['tier'],
	type: 'mostViewed' as const,
	line: `#${i + 1} most viewed on Congress.gov this week.`,
	whyYou: null,
	tags: [],
	action: action as WhatsMovingEntry['action'],
	eventDate: daysAgo(i),
	rank: i + 1,
	coverage:
		i === 0
			? [
					{ kind: 'news' as const, outlet: 'Politico', url: 'https://www.politico.com/', date: daysAgo(0) },
					{
						kind: 'report' as const,
						outlet: 'GDELT TV analysis: CNN',
						url: 'https://www.gdeltproject.org/',
						date: daysAgo(1),
					},
				]
			: [],
}));

export const mockWhatsMoving = (tab: WhatsMovingTab): WhatsMovingResponse => ({
	tab,
	generatedAt: new Date().toISOString(),
	nextCursor: null,
	entries:
		tab === 'pertinent'
			? [
					{
						billId: '119-hr-2347',
						title: 'Bipartisan American Affordability and Jobs Act of 2026',
						headline: 'Expands the child tax credit and funds apprenticeship programs.',
						type: 'yourRep',
						line: 'H.R. 2347 passed the House, 218–210.',
						whyYou: 'Your representative, Jane Doe, voted Yes.',
						tags: ['Your rep', 'Passed House', 'Roll-call vote'],
						action: 'message',
						eventDate: daysAgo(1),
						score: 92,
					},
					{
						billId: '119-s-88',
						title: 'Safer Streets Act',
						headline: 'Creates grants for local violence-prevention programs.',
						type: 'advanced',
						line: 'S. 88 was reported by the Senate Judiciary Committee.',
						whyYou: null,
						tags: ['Cleared committee'],
						action: 'vote',
						eventDate: daysAgo(2),
						score: 14,
					},
					{
						billId: '119-hr-1189',
						title: 'National Plan for Epilepsy Act',
						headline: 'Directs HHS to write a national plan for epilepsy research and care.',
						type: 'advanced',
						line: 'H.R. 1189 was signed into law.',
						whyYou: null,
						tags: [],
						action: 'read',
						eventDate: daysAgo(3),
						score: 41,
					},
					...introduced,
				]
			: trending,
	sources:
		tab === 'trending'
			? [
					{
						name: 'Congress.gov',
						url: 'https://www.congress.gov/most-viewed-bills',
						lastSuccessOn: daysAgo(0),
						stale: false,
					},
					{ name: 'GDELT Project', url: 'https://www.gdeltproject.org/', lastSuccessOn: daysAgo(0), stale: false },
					{ name: 'Politico', url: 'https://www.politico.com/', lastSuccessOn: daysAgo(0), stale: false },
				]
			: undefined,
});
