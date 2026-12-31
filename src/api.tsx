import type {
	AiSummary,
	BillCommentRecord,
	CongressMember,
	Cosponsorships,
	DashboardCard,
	DistrictHistory,
	LocalVotes,
	DonorSummary,
	PastRep,
	Topic,
	User,
	WhatsMovingResponse,
	WhatsMovingTab,
	BillText,
} from './types';
import type { BillQuery, BillFacetCounts, BillSort } from './constants/billFacets';
import { API_BASE_URL } from './config';
import type { WireKind, WirePage, WirePlatform } from './components/FeedComponents/feedPosts';
import { parseSenateVoteXML, parseHouseVoteXML } from './utils/parser-utils';

/** POST /me/cards said no: the card already exists (`id`) or the reader is at the limit (`max`). */
export class CardConflict extends Error {
	constructor(
		public reason: string,
		public id?: number,
		public max?: number,
	) {
		super(reason);
	}
}

export const Requests = {
	register: (
		username: string,
		email: string,
		password: string,
		address: {
			street: string;
			city: string;
			state: string;
			zipcode: string;
		},
		attest: boolean,
		checks: { ageConfirmed: boolean; turnstileToken?: string | null }
	) => {
		const url = `${API_BASE_URL}/auth/register`;

		// The server derives the delegation itself (Census district + roster) —
		// no client-side member resolution needed.
		return fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				username: username,
				email: email,
				password: password,
				address: {
					street: address.street,
					city: address.city,
					state: address.state,
					zipcode: address.zipcode,
				},
				attest: attest,
				ageConfirmed: checks.ageConfirmed,
				...(checks.turnstileToken ? { turnstileToken: checks.turnstileToken } : {}),
			}),
		})
			.then(async (response) => {
				if (!response.ok) {
					const errorBody = await response.json();
					throw new Error(errorBody.message || `HTTP Error: ${response.status}`);
				}

				return response.json();
			})
			.catch((error) => {
				return error.message;
			});
	},
	// Sign-up step 2: the emailed 6-digit code. Success creates the account and sets the
	// session cookie (so credentials must be included). Throws the server's error code,
	// with attemptsLeft attached for a wrong code.
	verifySignup: async (pendingId: string, code: string, remember = false): Promise<User> => {
		const res = await fetch(`${API_BASE_URL}/auth/register/verify`, {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ pendingId, code, remember }),
		});
		const body = await res.json().catch(() => ({}));
		if (!res.ok) throw Object.assign(new Error(body.message ?? `verify_failed_${res.status}`), body);
		return body.userInfo as User;
	},
	// Forgot password, step 1. The server answers the same whether or not the email has an account.
	forgotPassword: async (email: string) => {
		const res = await fetch(`${API_BASE_URL}/auth/password/forgot`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email }),
		});
		if (!res.ok) {
			const body = await res.json().catch(() => ({}));
			throw new Error(body.message ?? `forgot_failed_${res.status}`);
		}
	},
	// Step 2: code + new password. Success signs out every other session and signs this one in
	// (session cookie, so credentials must be included). Throws the server's error code.
	resetPassword: async (email: string, code: string, newPassword: string, remember = false): Promise<User> => {
		const res = await fetch(`${API_BASE_URL}/auth/password/reset`, {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, code, newPassword, remember }),
		});
		const body = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(body.message ?? `reset_failed_${res.status}`);
		return body.userInfo as User;
	},
	resendSignupCode: async (pendingId: string) => {
		const res = await fetch(`${API_BASE_URL}/auth/register/resend`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ pendingId }),
		});
		if (!res.ok) {
			const body = await res.json().catch(() => ({}));
			throw Object.assign(new Error(body.message ?? `resend_failed_${res.status}`), body); // keeps retryAfter
		}
	},
	async loginUser(credentials: { username: string; password: string; remember: boolean }) {
		try {
			const response = await fetch(`${API_BASE_URL}/auth/login`, {
				method: 'POST',
				// Without credentials the browser DISCARDS the Set-Cookie on the
				// response — the session would never exist.
				credentials: 'include',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify(credentials),
			});
			if (!response.ok) {
				const errorData = await response.json();
				throw new Error(errorData.message || 'Login failed');
			}

			const data = await response.json();
			return data;
		} catch (error) {
			// Keep the server's message (e.g. 'too_many_logins') so the form can explain it.
			throw error instanceof Error ? error : new Error('Login failed');
		}
	},
	// Permanently deletes the signed-in account and all its data; the server
	// also clears the session cookie. Throws the server's error code.
	deleteAccount: async (password: string) => {
		const res = await fetch(`${API_BASE_URL}/account`, {
			method: 'DELETE',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ password }),
		});
		if (res.ok) return;
		const body = await res.json().catch(() => ({}));
		if (res.status === 401 && body.message !== 'invalid_password') throw new Error('login_required');
		throw new Error(body.message || `delete_failed_${res.status}`);
	},
	// Whether the session cookie is still good: the user on 200, null on 401 (expired, past the 30-day limit,
	// or ended by a password reset). Anything else throws, so a network blip never signs anyone out.
	getSession: async (signal?: AbortSignal): Promise<User | null> => {
		const res = await fetch(`${API_BASE_URL}/me`, { credentials: 'include', signal });
		if (res.status === 401) return null;
		if (!res.ok) throw new Error(`session_check_failed_${res.status}`);
		return ((await res.json()) as { userInfo: User }).userInfo;
	},
	// The session cookie is httpOnly — only the server can clear it.
	logout: async () => {
		try {
			await fetch(`${API_BASE_URL}/logout`, { credentials: 'include' });
		} catch {
			// Cookie expires on its own within a day; local state is cleared regardless.
		}
	},
	// The caller's own delegation — cookie-authenticated. (The old by-user/:id
	// route let anyone enumerate users' districts.)
	getMembers: async () => {
		try {
			const res = await fetch(`${API_BASE_URL}/members/mine`, { credentials: 'include' });
			// An expired cookie isn't "no reps": let the caller send the reader back to sign in.
			if (res.status === 401) throw new Error('session_expired');
			if (!res.ok) throw new Error('Failed to fetch members');
			const data = await res.json();
			return data;
		} catch (err) {
			if (err instanceof Error && err.message === 'session_expired') throw err;
			console.error('Error fetching members:', err);
			return null;
		}
	},
	// The whole current Congress (public roster), for rep search. Throws so search can say it failed.
	getAllMembers: async (signal?: AbortSignal) => {
		const res = await fetch(`${API_BASE_URL}/members`, { signal });
		if (!res.ok) throw new Error(`Failed to fetch members (${res.status})`);
		return (await res.json()) as CongressMember[];
	},
	// Reps who used to represent the caller (left office, redistricted, moved),
	// newest endedAt first. Throws so the section can stay hidden on failure.
	getPastMembers: async (signal?: AbortSignal) => {
		const res = await fetch(`${API_BASE_URL}/members/mine/past`, { credentials: 'include', signal });
		if (!res.ok) throw new Error(`Failed to fetch past reps (${res.status})`);
		return (await res.json()) as PastRep[];
	},
	// Everyone who has held the caller's current seats (congress.gov, cached server-side).
	getDistrictHistory: async (signal?: AbortSignal) => {
		const res = await fetch(`${API_BASE_URL}/members/mine/district-history`, { credentials: 'include', signal });
		if (!res.ok) throw new Error(`Failed to fetch district history (${res.status})`);
		return (await res.json()) as DistrictHistory;
	},
	getVoteLog: async () => {
		try {
			const response = await fetch(`${API_BASE_URL}/votes`, {
				method: 'GET',
				credentials: 'include', // session rides in the httpOnly cookie
			});
			if (response.ok) {
				return await response.json();
			} else {
				console.error(`Failed to fetch vote log, status code: ${response.status}`);
				throw new Error(`HTTP error ${response.status} - ${response.statusText}`);
			}
		} catch (error) {
			console.error('Error fetching vote log:', error);
			throw error;
		}
	},
	// Throws on failure so callers never record a vote locally that the server
	// rejected. A 401 (expired/invalid JWT) throws 'session_expired' specifically.
	addVote: async (billId: string, vote: string, date: Date) => {
		const response = await fetch(`${API_BASE_URL}/votes`, {
			method: 'POST',
			credentials: 'include',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				billId: billId,
				vote: vote,
				date: date.toISOString(),
			}),
		});
		if (response.status === 401) throw new Error('session_expired');
		if (!response.ok) throw new Error(`Vote failed with status ${response.status}`);
		return response.json();
	},
	// Public. Never throws: no data just means no stated positions.
	getMemberCosponsorships: async (bioguideId: string): Promise<Cosponsorships> => {
		const empty: Cosponsorships = { sponsored: [], cosponsored: [] };
		try {
			const response = await fetch(`${API_BASE_URL}/members/${bioguideId}/cosponsorships`);
			if (!response.ok) throw new Error(`Cosponsorships failed with status ${response.status}`);
			return { ...empty, ...(await response.json()) };
		} catch (err) {
			console.error('Error fetching cosponsorships:', err);
			return empty;
		}
	},
	getMemberVoteLog: async (bioguideId: string) => {
		try {
			const data = await fetch(`${API_BASE_URL}/member_votes/${bioguideId}`);
			if (!data.ok) throw new Error('Failed to fetch member vote record');
			const memberVotes = await data.json();
			return memberVotes;
		} catch (err) {
			console.error('Error fetching member votes:', err);
			return null;
		}
	},
	addMemberVote: async (bioguideId: string, billId: string, vote: string, date: Date) => {
		try {
			await fetch(`${API_BASE_URL}/member_votes`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					bioguideId: bioguideId,
					billId: billId,
					vote: vote,
					date: date.toISOString(),
				}),
			});
		} catch (error) {
			console.error('Error posting vote:', error);
		}
	},

	// Record a constituent→member contact (CWC audit trail). The backend gates
	// this on verified email + Census-verified district + delegation membership.
	recordContactMessage: async (bioguideId: string, billId: string, body: string) => {
		const res = await fetch(`${API_BASE_URL}/contact/messages`, {
			method: 'POST',
			credentials: 'include',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({ bioguideId, billId, body }),
		});
		if (!res.ok) {
			const data = await res.json().catch(() => ({}));
			throw new Error(data.code ?? `contact_failed_${res.status}`);
		}
		return res.json();
	},
	/**
	 * Records that the reader wrote to or called the White House about a bill on the President's desk. Delegator
	 * doesn't send it (the reader pastes the draft into whitehouse.gov), so only the bill and the time are kept.
	 * False when the backend doesn't serve this yet (404).
	 */
	recordPresidentContact: async (billId: string) => {
		const res = await fetch(`${API_BASE_URL}/contact/president`, {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ billId }),
		});
		if (res.status === 404) return false;
		if (!res.ok) {
			const data = await res.json().catch(() => ({}));
			throw new Error(data.code ?? `contact_failed_${res.status}`);
		}
		return true;
	},
	// Census-backed address verification: validates the address AND returns the
	// congressional district it resolves to (free, authoritative, key-less).
	verifyAddress: async (address: { street: string; city: string; state: string; zipcode: string }) => {
		try {
			// POST, not GET: a query string would put the address in hosting request logs.
			const res = await fetch(`${API_BASE_URL}/location/verify`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(address),
			});
			return (await res.json()) as {
				valid: boolean;
				matchedAddress?: string;
				state?: string;
				district?: number;
			};
		} catch (error) {
			console.error('Error validating address:', error);
			return { valid: false };
		}
	},
	// Generate (or fetch the cached) AI summary for a bill. Login-gated and
	// rate-limited server-side; most bills already carry bill.aiSummary from the
	// backfill, so this is only the on-demand fallback. Throws a code per failure.
	translateLegalBill: async (billId: string): Promise<AiSummary> => {
		const res = await fetch(`${API_BASE_URL}/translate/${billId}`, {
			method: 'POST',
			credentials: 'include', // POST requires the session cookie
			headers: { 'Content-Type': 'application/json' },
		});
		const codes: Record<number, string> = {
			401: 'login_required',
			413: 'too_long',
			422: 'no_text',
			429: 'quota_exceeded',
		};
		if (!res.ok) throw new Error(codes[res.status] ?? `translate_failed_${res.status}`);
		const data = await res.json();
		if (data.aiSummary) return data.aiSummary as AiSummary;
		// Temporary: the backend still returns free text until it switches to aiSummary.
		if (typeof data.translation === 'string') {
			return {
				headline: '',
				whatItDoes: data.translation,
				whoItAffects: [],
				keyChanges: [],
				model: data.model ?? '',
				generatedAt: data.generatedAt ?? '',
				textVersion: '',
			};
		}
		throw new Error('translate_failed_empty');
	},
	// The signed-in user's 5Calls enrichment — the server locates them from the
	// zipcode on their account, so the client never holds location PII.
	getMyFiveCallsReps: async () => {
		const response = await fetch(`${API_BASE_URL}/fiveCallsRoutes/representatives/mine`, {
			credentials: 'include',
		});
		if (!response.ok) throw new Error(`5Calls lookup failed (${response.status})`);
		return response.json();
	},
	// Fetch a roll call straight from the recordedVote's own `url` (clerk.house.gov
	// or senate.gov), proxied through the backend allowlist. The host tells us which
	// parser to use, so House and Senate share one path.
	getRollCallByUrl: async (url: string) => {
		try {
			const res = await fetch(`${API_BASE_URL}/api/roll-call?url=${encodeURIComponent(url)}`);
			if (!res.ok) throw new Error(`HTTP error ${res.status}`);
			const xmlText = await res.text();
			const { metadata, votes } = url.includes('senate.gov')
				? parseSenateVoteXML(xmlText)
				: parseHouseVoteXML(xmlText);
			return [metadata, votes];
		} catch (err) {
			console.error('Failed to fetch or parse roll call:', err);
		}
	},
	// Pre-assembled bills straight from our DB — one call, no per-bill proxy fan-out.
	// The one place a bill-list query becomes a URL — facets (stage/roll-call),
	// personalization (voted), and pagination all serialize here.
	getBillsFromDb: async (opts: {
		congress: string | number;
		offset: number;
		limit?: number;
		query?: BillQuery;
		voted?: 'exclude' | 'only';
		sort?: BillSort | 'relevance';
		/** Full-text search (titles, summaries, subjects and the bill text), ranked; bills carry textMatch. */
		text?: string;
		/** A congress.gov policy area, e.g. "Health" (the dashboard's topic cards). */
		policyArea?: string;
		/** Free-text subject for a custom card ("artificial intelligence"): whole-word match on titles, summaries and subjects. */
		subject?: string;
	}) => {
		const params = new URLSearchParams({
			congress: String(opts.congress),
			offset: String(opts.offset),
			limit: String(opts.limit ?? 20),
		});
		if (opts.query?.stage?.length) params.set('stage', opts.query.stage.join(','));
		if (opts.query?.hasRollCall) params.set('hasRollCall', 'true');
		if (opts.query?.pending) params.set('pending', 'true');
		if (opts.sort) params.set('sort', opts.sort);
		if (opts.voted) params.set('voted', opts.voted);
		if (opts.policyArea) params.set('policyArea', opts.policyArea);
		if (opts.subject) params.set('subject', opts.subject);
		if (opts.text) params.set('text', opts.text);
		try {
			// Cookie-authenticated when a session exists; harmless for guests.
			let res = await fetch(`${API_BASE_URL}/bills?${params}`, { credentials: 'include' });
			if (res.status === 401 && opts.voted === 'exclude') {
				// Stale session: serve the unpersonalized feed rather than nothing —
				// the client-side vote filter still hides this user's own votes.
				params.delete('voted');
				res = await fetch(`${API_BASE_URL}/bills?${params}`);
			}
			if (!res.ok) throw new Error(`HTTP error ${res.status}`);
			return await res.json(); // { total, limit, offset, bills }
		} catch (err) {
			console.error('Error fetching bills:', err);
			return { bills: [] };
		}
	},
	// Facet counts for the filter menu. Signed in, the token personalizes them
	// to the caller's unvoted remainder — same question the feed answers.
	getBillFacets: async (congress: string | number) => {
		const res = await fetch(`${API_BASE_URL}/bills/facets?congress=${congress}`, { credentials: 'include' });
		if (!res.ok) throw new Error(`Failed to load bill facets (${res.status})`);
		return res.json() as Promise<BillFacetCounts>;
	},
	// Per-bill discussion thread — fetched only when the chat panel opens, never
	// in the feed payload (the list carries just commentCount).
	getBillComments: async (billId: string, cursor?: number) => {
		const params = cursor ? `?cursor=${cursor}` : '';
		const res = await fetch(`${API_BASE_URL}/bills/${billId}/comments${params}`);
		if (!res.ok) throw new Error(`Failed to load comments (${res.status})`);
		return res.json() as Promise<{ comments: BillCommentRecord[]; nextCursor: number | null }>;
	},
	// Throws on failure (like addVote) so the panel never shows a comment the
	// server rejected; 401 throws 'session_expired'.
	addBillComment: async (billId: string, body: string) => {
		const res = await fetch(`${API_BASE_URL}/bills/${billId}/comments`, {
			method: 'POST',
			credentials: 'include',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({ body }),
		});
		if (res.status === 401) throw new Error('session_expired');
		if (!res.ok) throw new Error(`Comment failed with status ${res.status}`);
		return res.json() as Promise<BillCommentRecord>;
	},
	// How app users in the caller's own state and House district voted on one
	// bill. The server uses the caller's stored location, so the frontend never
	// handles the user's district. Small groups come back suppressed.
	getLocalVotes: async (billId: string, signal?: AbortSignal) => {
		const res = await fetch(`${API_BASE_URL}/bills/${billId}/constituent-votes/mine`, {
			credentials: 'include',
			signal,
		});
		if (!res.ok) throw new Error(`Failed to load constituent votes (${res.status})`);
		return res.json() as Promise<LocalVotes>;
	},
	// FEC donor summary for a member (cached server-side). 404 = no FEC mapping.
	getMemberDonors: async (bioguideId: string, signal?: AbortSignal) => {
		const res = await fetch(`${API_BASE_URL}/members/${bioguideId}/donors`, { signal });
		if (res.status === 404) return null;
		if (!res.ok) throw new Error(`Failed to load donor data (${res.status})`);
		return res.json() as Promise<DonorSummary>;
	},
	// The Wire, newest first. Pass the previous page's nextCursor to load more.
	getWire: async (
		params: { kind?: WireKind; platform?: WirePlatform; cursor?: number | null },
		signal?: AbortSignal
	) => {
		const query = new URLSearchParams();
		if (params.kind) query.set('kind', params.kind);
		if (params.platform) query.set('platform', params.platform);
		if (params.cursor) query.set('cursor', String(params.cursor));
		const res = await fetch(`${API_BASE_URL}/wire?${query}`, { signal });
		if (!res.ok) throw new Error(`Failed to load The Wire (${res.status})`);
		return res.json() as Promise<WirePage>;
	},
	// What's Moving. Public; the session cookie (when present) adds the reader's
	// own "your rep" entries. Throws 'not_built' on 404 while the endpoint is new.
	// asOf (YYYY-MM-DD) is for local testing only; the production backend ignores it.
	getWhatsMoving: async (
		tab: WhatsMovingTab,
		opts: { cursor?: string | null; asOf?: string; signal?: AbortSignal } = {}
	) => {
		const { cursor, asOf, signal } = opts;
		const query = new URLSearchParams({ tab, limit: '20' });
		if (cursor) query.set('cursor', cursor);
		if (asOf) query.set('asOf', asOf);
		const res = await fetch(`${API_BASE_URL}/log?${query}`, { credentials: 'include', signal });
		if (res.status === 404) throw new Error('not_built');
		if (!res.ok) throw new Error(`Failed to load What's Moving (${res.status})`);
		return res.json() as Promise<WhatsMovingResponse>;
	},
	// Personal preferences for What's Moving (spec: "Personal preferences").
	// Policy areas a reader can follow, with how many current bills each has.
	getTopics: async () => {
		const res = await fetch(`${API_BASE_URL}/topics`);
		if (!res.ok) throw new Error(`Failed to load topics (${res.status})`);
		return (await res.json()) as { topics: Topic[] };
	},
	getMyTopics: async () => {
		const res = await fetch(`${API_BASE_URL}/me/topics`, { credentials: 'include' });
		if (!res.ok) throw new Error(`Failed to load your topics (${res.status})`);
		return ((await res.json()) as { topics: string[] }).topics;
	},
	/**
	 * Your topics with when you last opened each one's dashboard card. `lastSeen` is empty until the
	 * backend serves it; a topic missing from it has never been opened.
	 */
	getMyTopicsSeen: async () => {
		const res = await fetch(`${API_BASE_URL}/me/topics`, { credentials: 'include' });
		if (!res.ok) throw new Error(`Failed to load your topics (${res.status})`);
		const body = (await res.json()) as { topics: string[]; lastSeen?: Record<string, string | null> };
		return { topics: body.topics, lastSeen: body.lastSeen ?? null };
	},
	/** Marks a topic's card opened now. False when the backend doesn't serve this yet (404). */
	markTopicSeen: async (topic: string) => {
		const res = await fetch(`${API_BASE_URL}/me/topics/seen`, {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ topic }),
		});
		if (res.status === 404) return false;
		if (!res.ok) throw new Error(`Failed to mark the topic seen (${res.status})`);
		return true;
	},
	setMyTopics: async (topics: string[]) => {
		const res = await fetch(`${API_BASE_URL}/me/topics`, {
			method: 'PUT',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ topics }),
		});
		if (!res.ok) throw new Error(`Failed to save your topics (${res.status})`);
		// The saved set, sorted and de-duplicated by the server.
		return ((await res.json()) as { topics: string[] }).topics;
	},
	// Which of the reader's members they've messaged about which bill (no message text). 404 until the backend ships it.
	getMyContacts: async () => {
		const res = await fetch(`${API_BASE_URL}/me/contacts`, { credentials: 'include' });
		if (!res.ok) throw new Error(`Failed to load your messages (${res.status})`);
		// createdAt: when the latest message for that bill and rep was sent.
		return ((await res.json()) as { contacts: { billId: string; bioguideId: string; createdAt?: string }[] })
			.contacts;
	},
	// The reader's dashboard cards on subjects they picked. Kept on the server, never on the device.
	// null means the backend doesn't have cards yet (404), so the dashboard hides "add a card".
	getMyCards: async (): Promise<DashboardCard[] | null> => {
		const res = await fetch(`${API_BASE_URL}/me/cards`, { credentials: 'include' });
		if (res.status === 404) return null;
		if (!res.ok) throw new Error(`Failed to load your cards (${res.status})`);
		return ((await res.json()) as { cards: DashboardCard[] }).cards;
	},
	addMyCard: async (card: { kind: 'subject'; query: string; label: string }) => {
		const res = await fetch(`${API_BASE_URL}/me/cards`, {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(card),
		});
		if (res.status === 409) {
			// Already have it ({message:'duplicate', id}) or at the cap ({message:'card_limit', max}).
			const body = (await res.json()) as { message: string; id?: number; max?: number };
			throw new CardConflict(body.message, body.id, body.max);
		}
		if (!res.ok) throw new Error(`Failed to add the card (${res.status})`);
		return (await res.json()) as DashboardCard;
	},
	deleteMyCard: async (id: number) => {
		const res = await fetch(`${API_BASE_URL}/me/cards/${id}`, {
			method: 'DELETE',
			credentials: 'include',
		});
		if (!res.ok) throw new Error(`Failed to remove the card (${res.status})`);
	},
	markCardSeen: async (id: number) => {
		const res = await fetch(`${API_BASE_URL}/me/cards/${id}/seen`, {
			method: 'POST',
			credentials: 'include',
		});
		if (!res.ok) throw new Error(`Failed to mark the card seen (${res.status})`);
	},
	// When the reader commented on which bills (no text). null until the backend serves it (404).
	/** A bill's full text, current version. Null when the bill has no usable text (404 no_text). */
	getBillText: async (billId: string, signal?: AbortSignal): Promise<BillText | null> => {
		const res = await fetch(`${API_BASE_URL}/bills/${encodeURIComponent(billId)}/text`, { signal });
		if (res.status === 404) {
			const body = await res.json().catch(() => null);
			if (body?.message === 'no_text') return null;
		}
		if (res.status === 429) throw new Error('rate_limited');
		if (!res.ok) throw new Error(`text_failed_${res.status}`);
		return (await res.json()) as BillText;
	},
	getMyComments: async () => {
		const res = await fetch(`${API_BASE_URL}/me/comments`, { credentials: 'include' });
		if (res.status === 404) return null;
		if (!res.ok) throw new Error(`Failed to load your comments (${res.status})`);
		return ((await res.json()) as { comments: { billId: string; createdAt: string }[] }).comments;
	},
	getMyFollows: async () => {
		const res = await fetch(`${API_BASE_URL}/me/follows`, { credentials: 'include' });
		if (!res.ok) throw new Error(`Failed to load followed bills (${res.status})`);
		return ((await res.json()) as { billIds: string[] }).billIds;
	},
	setFollow: async (billId: string, follow: boolean) => {
		const res = await fetch(`${API_BASE_URL}/bills/${encodeURIComponent(billId)}/follow`, {
			method: follow ? 'POST' : 'DELETE',
			credentials: 'include',
		});
		if (!res.ok) throw new Error(`Failed to ${follow ? 'follow' : 'unfollow'} bill (${res.status})`);
	},
	getBillById: async (id: string, signal?: AbortSignal) => {
		try {
			const res = await fetch(`${API_BASE_URL}/bills/${id}`, { signal });
			if (!res.ok) return null;
			return await res.json();
		} catch (err) {
			console.error('Error fetching bill:', err);
			return null;
		}
	},
};
// Look a bill up by type/number; reads our assembled DB bill (with congress.gov
// proxy fallback). Summary HTML is sanitized where it's injected (BillCard).
export const searchForBill = async (billType: string, billNumber: string, signal?: AbortSignal) => {
	return Requests.getBillById(`119-${billType.toLowerCase()}-${billNumber}`, signal);
};
