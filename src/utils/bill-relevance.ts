/*
 * Ceremonial naming bills: naming or renaming a post office, federal building, courthouse, VA clinic
 * and the like after someone. Dozens are filed each Congress and most pass without debate, so they
 * crowd the lists that are meant to show what needs attention. Filtered in two places only: the
 * bill page's hopper (which already leaves out bills the reader voted on) and the dashboard's
 * "Things that need you", for followed bills the reader hasn't voted on. A bill the reader voted on,
 * found by number or sees on Trending mattered for a reason, so it is never hidden.
 *
 * Matched on the title, which follows a fixed form: "To designate the facility of the United States
 * Postal Service located at ... as the "... Post Office Building"." It must open with designate, name
 * or rename (so "Providing for consideration of ... to designate ..." and "To designate Haiti for
 * temporary protected status" don't match) and name a kind of building.
 */
const NAMING_OPENER = /^\s*(?:a bill\s+)?to\s+(?:re)?(?:designate|name|rename)\b/i;
const BUILDING =
	/\b(?:post office|postal|facilit(?:y|ies)|building|courthouse|clinic|medical center|visitor center|station|chancery)\b/i;
// Follow-ups on an already-named post office ("To change the address of the postal facility designated in honor of ...").
const NAMED_POSTAL_FACILITY = /\bpostal facility designated in honor of\b/i;

export const isNamingBill = (title: string | null | undefined) =>
	!!title && ((NAMING_OPENER.test(title) && BUILDING.test(title)) || NAMED_POSTAL_FACILITY.test(title));
