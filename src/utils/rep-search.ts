import type { CongressMember } from '../types';

const STATES: Record<string, string> = {
	AL: 'Alabama',
	AK: 'Alaska',
	AS: 'American Samoa',
	AZ: 'Arizona',
	AR: 'Arkansas',
	CA: 'California',
	CO: 'Colorado',
	CT: 'Connecticut',
	DE: 'Delaware',
	DC: 'District of Columbia',
	FL: 'Florida',
	GA: 'Georgia',
	GU: 'Guam',
	HI: 'Hawaii',
	ID: 'Idaho',
	IL: 'Illinois',
	IN: 'Indiana',
	IA: 'Iowa',
	KS: 'Kansas',
	KY: 'Kentucky',
	LA: 'Louisiana',
	ME: 'Maine',
	MD: 'Maryland',
	MA: 'Massachusetts',
	MI: 'Michigan',
	MN: 'Minnesota',
	MS: 'Mississippi',
	MO: 'Missouri',
	MT: 'Montana',
	NE: 'Nebraska',
	NV: 'Nevada',
	NH: 'New Hampshire',
	NJ: 'New Jersey',
	NM: 'New Mexico',
	NY: 'New York',
	NC: 'North Carolina',
	ND: 'North Dakota',
	MP: 'Northern Mariana Islands',
	OH: 'Ohio',
	OK: 'Oklahoma',
	OR: 'Oregon',
	PA: 'Pennsylvania',
	PR: 'Puerto Rico',
	RI: 'Rhode Island',
	SC: 'South Carolina',
	SD: 'South Dakota',
	TN: 'Tennessee',
	TX: 'Texas',
	UT: 'Utah',
	VT: 'Vermont',
	VI: 'Virgin Islands',
	VA: 'Virginia',
	WA: 'Washington',
	WV: 'West Virginia',
	WI: 'Wisconsin',
	WY: 'Wyoming',
};

const fold = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase();

// The roster stores full state names; people type "NY" as often as "New York".
const stateName = (state: string) => STATES[state.toUpperCase()] ?? state;

/**
 * Members matching every word of the query, by name or state; "NY-10" or "NY 10" also narrows to a
 * House district. Accents are ignored, so "sanchez" finds Sánchez.
 */
export const searchMembers = (members: CongressMember[], query: string) => {
	const raw = query.trim();
	if (!raw) return [];
	const district = raw.match(/^([a-z]{2})[\s-]*(\d{1,2})$/i);
	if (district) {
		const state = fold(stateName(district[1]));
		return members.filter((m) => fold(m.state ?? '') === state && String(m.district) === String(Number(district[2])));
	}
	const words = fold(raw).split(/\s+/);
	return members.filter((m) => {
		const state = fold(stateName(m.state ?? ''));
		const name = fold(m.name ?? '');
		return words.every((word) => {
			// A bare two-letter word is most likely a state code: match it exactly, not inside names
			// ("ny" shouldn't find Sydney), though still as a whole name ("Al Green").
			const code = word.length === 2 ? STATES[word.toUpperCase()] : undefined;
			if (code) return state === fold(code) || name.split(/[\s.,]+/).includes(word);
			return name.includes(word) || state.includes(word);
		});
	});
};
