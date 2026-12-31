export interface RecordedVote {
	chamber: string;
	congress: number;
	date: string;
	rollNumber: number;
	sessionNumber: number;
	url: string;
}
export interface Actions {
	actionCode: string;
	actionDate: string;
	sourceSystem: { code: number; name: string };
	text: string;
	type: string;
	recordedVotes: RecordedVote[];
}

interface Committees {
	count: number;
	url: string;
}

interface Cosponsors {
	count: number;
	countIncludingWithdrawnCosponsors: number;
	url: string;
}

interface LatestAction {
	actionDate: string;
	text: string;
}

interface Sponsor {
	bioguideId: string;
	firstName: string;
	fullName: string;
	isByRequest: string;
	lastName: string;
	middleName: string;
	party: string;
	state: string;
	url: string;
}

interface Titles {
	count: number;
	url: string;
}

export type BillCommentRecord = {
	id: number;
	body: string;
	username: string;
	createdAt: string;
};

export interface Bill {
	id: string;
	/** AI summary built from the bill text; null until generated (or no text). */
	aiSummary?: AiSummary | null;
	/** AI comparison of the latest text version with the previous real draft; null until generated. */
	aiChanges?: AiChanges | null;
	/** Only on ?text= results: where the words appear in the bill text; null when they matched elsewhere. */
	textMatch?: TextMatch | null;
	commentCount?: number;
	/** Derived legislative stage (Introduced / In Committee / Passed House|Senate|Both Chambers / To President / Became Law / Vetoed / Failed). */
	stage?: string | null;
	subjects: { legislativeSubjects?: { name: string }[] };
	actions: Actions[];
	committees: Committees;
	congress: number;
	cosponsors: Cosponsors;
	introducedDate: string;
	latestAction: LatestAction;
	number: string;
	originChamber: string;
	originChamberCode: string;
	sponsors: Sponsor[];
	summary: string;
	title: string;
	titles: Titles;
	textVersions?: {
		count: number;
		url: string;
	};
	type: string;
	updateDate: string;
	updateDateIncludingText: string;
	url: string;
	policyArea: {
		name: string;
	};
}
export type FrontEndRegistrant = {
	username: string;
	email: string;
	password: string;
	address: {
		street: string;
		city: string;
		state: string;
		zipcode: string;
	};
};
// Deliberately PII-free: this object lives in localStorage. Location data
// (zipcode/district/address) stays server-side behind authenticated routes.
export type User = {
	id: number;
	username: string;
	emailVerified?: boolean;
};

export interface Vote {
	userId: number;
	billId: string;
	vote: 'Yes' | 'No';
	/** The latest vote date (an update moves it). */
	date: Date;
	/** When the reader first voted on the bill; absent until the backend sends it. */
	firstVotedAt?: string;
	/** When they last changed it; null if never. Absent until the backend sends it. */
	revisedAt?: string | null;
}

export type AddressInformation = {
	city: string;
	district: string;
	officeAddress: string;
	phoneNumber: string;
	zipCode: number;
};

export type Depiction = {
	attribution: string;
	imageUrl: string;
};

export type LegislationInfo = {
	count: number;
	url: string;
};

export type PartyHistory = {
	party: string;
	startDate?: string;
	endDate?: string;
};

export type Term = {
	congress: string;
	startDate: string;
	endDate: string;
	state: string;
	district?: string;
};

export type FieldOffice = {
	phone: string;
	city: string;
};

// One continuous span in a chamber (backend merges consecutive Congresses). Years only:
// congress.gov gives no exact dates. endYear can be set for a sitting appointee, so use
// currentMember, not endYear, to tell whether someone is in office now.
export type ChamberTerm = {
	chamber: 'House' | 'Senate';
	startYear: number;
	endYear: number | null;
	startCongress: number;
	endCongress: number;
};

export type CongressMember = {
	addressInformation: AddressInformation;
	area: 'US House' | 'US Senate';
	chamber?: 'House' | 'Senate';
	bioguideId: string;
	birthYear: string;
	cosponsoredLegislation: LegislationInfo;
	currentMember: boolean;
	depiction: Depiction;
	directOrderName: string;
	district: string;
	field_offices: FieldOffice[];
	firstName: string;
	honorificName: string;
	id: string;
	invertedOrderName: string;
	lastName: string;
	name: string;
	officialWebsiteUrl: string;
	party: string;
	partyHistory: PartyHistory[];
	phone: string;
	photoURL: string;
	reason: string;
	sponsoredLegislation: LegislationInfo;
	state: string;
	terms: Term[];
	/** Oldest first; null until the backend has filled it (treat as unknown). */
	chamberTerms?: ChamberTerm[] | null;
	updateDate: string; // ISO date string
	url: string;
};

// One entry of GET /members/mine/past — the member's most recent span as the
// caller's rep. startedAt is null for links that predate rep history.
export type PastRepReason = 'left_office' | 'redistricted' | 'moved' | 'other';
export type PastRep = {
	member: CongressMember;
	startedAt: string | null;
	endedAt: string;
	reason: PastRepReason;
};

// GET /members/mine/district-history — everyone who has held the caller's
// current seats (House district number + state Senate seats), from congress.gov.
// `member` is a congress.gov subset, not a full DB row: no phone/currentMember.
export type SeatHistoryMember = Pick<
	CongressMember,
	'id' | 'name' | 'firstName' | 'lastName' | 'party' | 'state' | 'district' | 'chamber' | 'photoURL' | 'url'
>;
export type SeatTerm = {
	member: SeatHistoryMember;
	chamber: 'House' | 'Senate';
	state: string;
	district: number | null;
	startYear: number;
	endYear: number | null;
	startCongress: number;
	endCongress: number;
};
export type DistrictHistory = {
	// Both null (and terms empty) when the user's state can't be resolved.
	seats: { house: { state: string; district: number } | null; senate: { state: string } | null };
	coverageFromYear: number;
	terms: SeatTerm[];
};

// Structured AI summary of a bill's text (backend: bill.aiSummary and /translate).
export type AiSummary = {
	headline: string;
	whatItDoes: string;
	whoItAffects: string[];
	keyChanges: string[];
	model: string;
	generatedAt: string;
	/** govinfo version code the summary was built from ("ih", "rh", "enr"…). */
	textVersion: string;
};

// A passage of bill text around a full-text search hit. marks are [start, length] offsets into snippet.
export type TextMatch = { snippet: string; marks: [number, number][] };

// "What changed in this version" (backend: bill.aiChanges, services/aiChanges).
export type AiChanges = {
	fromVersion: string;
	toVersion: string;
	fromLabel: string; // "Introduced in House"
	toLabel: string; // "Engrossed in House"
	changes: string[];
	/** The texts differ only in formatting or the clerk's trailer. */
	noChange: boolean;
	model: string | null;
	generatedAt: string;
	/** When the newer version was published (YYYY-MM-DD); absent until the backend sends it. */
	toDate?: string | null;
};

export type Representative5Calls = {
	id: string;
	name: string;
	phone: string;
	url: string;
	photoURL: string;
	party: string;
	state: string;
	district?: string; // optional, since senators don't have it
	reason: string;
	area: 'US House' | 'US Senate';
	field_offices: FieldOffice[];
};

export type MemberVote = {
	bioguideId: string;
	billId: string;
	vote: 'Yea' | 'Nay' | 'Present' | 'Not Voting';
	date: string; // ISO date string
	/** Set on rows the server took from a bill's final roll call; null on older rows the app recorded at vote time. */
	rollCallId?: string | null;
};

// GET /members/:bioguideId/cosponsorships — every stated position from sponsoring. Dates are YYYY-MM-DD.
export type Cosponsorships = {
	sponsored: { billId: string; date: string }[];
	cosponsored: { billId: string; date: string; withdrawnDate: string | null; original: boolean }[];
};
type PartyVotes = {
	yes: number;
	no: number;
	present: number;
	not_voting: number;
};

export type RollCall = {
	copyright: string;
	results: {
		votes: {
			vacant_seats: Array<Record<string, unknown>>;
			vote: {
				amendment: Record<string, unknown>;
				bill: string;
				chamber: string;
				congress: number;
				date: string;
				democratic: PartyVotes;
				description: string;
				independent: PartyVotes;
				positions: Array<Record<string, unknown>>;
				question: string;
				question_text: string;
				republican: PartyVotes;
				result: string;
				roll_call: number;
				session: number;
				source: string;
				time: string;
				total: PartyVotes;
				url: string;
				vote_type: string;
			};
		};
	};
	status: string;
};

// GET /bills/:id/constituent-votes/mine: how app users in the caller's state
// and House district voted. Groups below minGroupSize come back suppressed so
// no one's vote is exposed. district is null for at-large states.
export type VoteGroup =
	| { label: string; suppressed?: false; yes: number; no: number; total: number }
	| { label: string; suppressed: true };
export type LocalVotes = {
	billId: string;
	minGroupSize: number;
	state: VoteGroup | null;
	district: VoteGroup | null;
};

// Campaign-finance summary served by /members/:bioguideId/donors (FEC data).
export type DonorEntry = { name: string; total: number };
export type DonorSummary = {
	bioguideId: string;
	candidateId: string;
	committee: { id: string; name: string };
	/** Two-year cycle the numbers cover, e.g. 2026 = 2025–2026. */
	cycle: number;
	topEmployers: DonorEntry[];
	topPacs: DonorEntry[];
	fetchedAt: string;
};

// What's Moving (GET /log): a ranked list of bills, each with one action.
export type WhatsMovingTab = 'pertinent' | 'trending';
export type WhatsMovingEntry = {
	billId: string;
	title: string;
	headline: string | null; // aiSummary.headline
	// How close the bill is to becoming law. On Trending, null = not pending (became law, failed, older Congress).
	tier?: null | 'toPresident' | 'vetoed' | 'passedBoth' | 'passedOneChamber' | 'reported' | 'introduced';
	// pending = no movement this week; mostViewed = Trending (congress.gov most-viewed list).
	type: 'pending' | 'advanced' | 'rollcall' | 'yourRep' | 'mostViewed';
	line: string; // "H.R. 2913 is waiting on a Senate vote. It passed the House on Jun 4."
	whyYou: string | null; // signed-in only: "Your representative voted Yes."
	tags: string[];
	action: 'vote' | 'message' | 'read'; // Pertinent never sends 'read' (every bill is pending)
	myVote?: 'Yes' | 'No' | null; // signed-in reader's own vote
	followed?: boolean; // the signed-in reader follows this bill
	eventDate: string | null; // YYYY-MM-DD the line refers to
	score?: number; // Trending only
	rank?: number; // Trending: position in the list (1 = most attention)
	// Trending only: what put the bill on the list (only signals that counted).
	signals?: { mostViewedRank?: number; reports?: number; outlets?: number };
	coverage?: TrendingCoverage[]; // Trending only: links to where it's discussed, newest first
	companions?: string[]; // Trending only: other bills grouped into this row (e.g. the Senate version)
};
// Where a Trending bill is discussed. Never a quote or headline (spec: "links only").
// news = an article, linked. broadcast = a TV or C-SPAN show that discussed it, named but not linked.
export type TrendingCoverage =
	| { kind: 'news'; outlet: string; url: string; date: string } // outlet: "Politico"; date: YYYY-MM-DD
	| { kind: 'broadcast'; outlet: string; show: string; date: string }; // outlet: "CNN"; show: "The Lead with Jake Tapper"
// A source Trending draws on; credited above the list. stale = no successful fetch in 3 days.
export type AttentionSource = { name: string; url: string; lastSuccessOn: string | null; stale: boolean };
export type WhatsMovingResponse = {
	tab: WhatsMovingTab;
	generatedAt: string;
	entries: WhatsMovingEntry[];
	nextCursor?: string | null; // null or absent = no more pages
	sources?: AttentionSource[]; // Trending only
};

// A congress.gov policy area a reader can follow on What's Moving.
export type Topic = { name: string; billCount: number };

/** A dashboard card on a subject the reader picked (GET /me/cards). */
export type DashboardCard = {
	id: number;
	kind: 'subject' | 'policyArea';
	/** Normalized (trimmed, lowercased) for subject cards: send this to /bills?subject=, show `label`. */
	query: string;
	label: string;
	position: number;
	lastSeenAt: string | null;
	createdAt: string;
	/** Pending current-Congress bills that match. */
	total: number;
	/** Of those, the ones whose latest action is after lastSeenAt (all of them if never opened). */
	newCount: number;
};

// A bill's full text (GET /bills/:id/text): plain text, line breaks as govinfo publishes them.
export type BillText = { billId: string; version: string; text: string; fetchedAt: string };
