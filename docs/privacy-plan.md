# Delegator privacy plan

Status: draft, 2026-12-04. Covers the frontend (this repo) and DelegatorBackend.

## Principles

1. **Votes and messages are political opinions.** Treat them as sensitive data
   (GDPR Art. 9 and several U.S. state privacy laws put political views in a
   special category).
2. **Public output is aggregate-only, with a minimum group size.** No endpoint
   or page may reveal how an identifiable person voted.
3. **Store the least that still makes the feature work.** Keep anything that
   identifies a person on the server only, behind authentication.
4. **Users can see, download and delete their data.**
5. **The public privacy page promises only what's built.**

## Data inventory

| Data | Where | Why | Keep? |
|---|---|---|---|
| `{id, username, emailVerified}` | Browser localStorage | Session UI | Yes (no PII) |
| Rep lists (house/senate) | Browser localStorage | Faster first paint | Yes (public data) |
| Vote history | Browser memory only | Vote buttons | Yes (never persisted on device) |
| Username, email, password hash | `User` | Account | Yes |
| Street, city, state, zip | `User` | District resolution; CWC needs the full address | Yes, encrypted (P1) |
| District, derived state, verification fields | `User` | Rep assignment, aggregates | Yes |
| Votes (user, bill, yes/no, date) | `Vote` | Vote log, aggregates | Yes, never public individually |
| Comments | `BillComment` | Public discussion under the username | Yes (users know it's public) |
| Contact messages | `ContactMessage` | Drafts now, CWC delivery later | Yes; set a retention period (P2) |

Address validation uses the **U.S. Census Bureau Geocoder** (`src/services/districtResolver.ts`)
for the address → district step. The address is sent to the Census API; nothing else is.

## Why votes stay on the server

Keeping votes only in the browser would break the planned features:
- **Maps and percentages** need the server to count votes, and the counts need each voter's district.
- **CWC delivery** needs the constituent's name, address and email on the server.
- Votes kept only in the browser vanish on a new device or a cleared cache.

So the plan protects server-side data; it doesn't move it to devices.

## Findings in the current code

1. **`GET /bills/:id/constituent-votes` can reveal an individual's vote** (backend,
   `src/router/bill.router.ts`). It needs no login and returns exact yes/no counts per
   member. If a member has one app user among their constituents, the counts show that
   person's vote. Fix in P0.
2. **There's no way to delete an account or export data.** There are no routes for either.
3. **The User table has no first or last name.** CWC requires them.
4. **`GET /bills/:id/contact-counts`** returns exact counts per member. That's lower risk
   (it reveals that someone wrote, not what they said), but it should follow the same
   minimum-group rule.
5. **The dev email provider logs full emails to the console**
   (`src/services/emailProvider.ts`). Confirm it can never run in production.

## Plan

### P0: before launching maps or percentages

- **Minimum group size for every aggregate** (`constituent-votes`, `contact-counts`,
  and the future map and percentage endpoints).
  - Below `K = 10` total, return `{ suppressed: true }` instead of counts.
  - Apply the rule to the yes/no split as well. If every vote in a group is the same
    (e.g. 12–0), that's acceptable only because no single person is identified, and
    only when the total is at least K.
  - Write one shared helper so every aggregate applies the rule the same way.
  - Frontend: show "Not enough votes in this district yet" when suppressed.
- **Maps aggregate by district only.** Never by zip, city or point: a district has
  about 760k people, while a zip or street can identify a household.
- **No endpoint returns another user's votes.** `GET /votes` must stay scoped to the
  logged-in user. Add a test.

### P1: before CWC / direct email to representatives

- **Collect first and last name.** Ask at the user's first direct message, not at
  registration, so people who only vote never have to give it.
- **Ask for consent each time a message is sent.** Say plainly: "Your name, address
  and email will be sent to [Rep]'s office with this message."
- **Encrypt the address fields at rest.** Either encrypt at the application level
  (key in a Railway env var) or encrypt the columns. Keep `district` and `state`
  unencrypted, since aggregates need them.
- **Log hygiene.** No address, email or vote contents in logs or error reports.
  Audit the `console.*` calls in the backend.
- **Publish the public privacy page** (see below). CWC vendor approval generally
  expects one.

### P2: soon after

- **Account deletion** (`DELETE /account`). Deletes the user, votes, contact messages
  and rep history. Comments are either deleted or kept as "[deleted user]"; decide which.
  Aggregates shrink with it.
- **Data export** (`GET /account/export`). Returns the user's account, address, votes,
  comments and messages as JSON.
- **Retention.** Contact messages: delete the body N months after delivery, keep only
  the count. Unverified accounts: purge after 30 days.
- **Production database access.** Limit it to the owner. Use the Railway private
  network only, and check whether the Postgres public proxy is turned on.
- **Region.** Postgres is in SFO while the backend is in US East. That's mainly
  latency, but co-locating them reduces the traffic that crosses regions.

## Public privacy page (article)

Write it once the P0 items have shipped, and update it with each phase. In plain
language, it should cover:

- **What we collect and why:** the table above, simplified.
- **What's public:** comments under your username; vote totals only, and only once
  enough people have voted.
- **What's never public:** your address, your email, how you voted.
- **Who we share with:**
  - the Census Geocoder (your address, to find your district)
  - your representative's office (only when you send a message)
  - Anthropic (bill text only, for AI summaries; no user data)
- **Your controls:** delete your account and download your data (once P2 ships).
- **Contact for privacy questions,** and the date the page last changed.

## Open questions

- Which "Soapbox" API is meant? Its data requirements are still unknown.
- When an account is deleted, are comments deleted or anonymized?
- The value of K: 10 is a common starting point. Raise it if early district counts are tiny.
