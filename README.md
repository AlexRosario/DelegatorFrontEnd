# Delegator — frontend

Delegator helps people follow what Congress is doing and make their voice heard. Users can browse federal bills, see who represents them, vote yes or no on bills, follow bills and topics, and contact their members of Congress.

Live at **[delegatorus.org](https://delegatorus.org)**. The API lives in the companion repo, **DelegatorBackend**.

## Features

- **What's Moving** (`/`) — bills that are advancing, trending on congress.gov, or new in the hopper
- **Bills** (`/bills`) — a filterable, swipeable bill feed with AI summaries, status, roll-call results and constituent vote totals
- **Reps** — your House member and senators, past reps for your district, voting records and top donors
- **The Wire** (`/feed`) — posts from members of Congress and curated sources
- **Accounts** — sign-up with address-based district matching, email verification, bot check, and account deletion

## Tech stack

React 19 · TypeScript · Vite 7 · React Router 7 · MUI 7 · SCSS · zod

## Getting started

Requirements: Node 22+ and a running DelegatorBackend (default `http://localhost:8080`).

```bash
npm install
cp .env.example .env   # fill in values; all are optional for local dev
npm run dev            # http://localhost:5173
```

### Environment variables

| Variable                              | Purpose                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| `VITE_API_URL`                        | Backend base URL. Defaults to `http://localhost:8080`                                       |
| `VITE_TURNSTILE_SITE_KEY`             | Cloudflare Turnstile site key for the sign-up bot check. Leave empty to turn it off locally |
| `VITE_GOOGLE_API_KEY`, `VITE_API_KEY` | Third-party keys used by the client                                                         |

Vite includes every `VITE_` variable in the public JavaScript bundle, so never put a secret in one.

## Scripts

| Command           | What it does                         |
| ----------------- | ------------------------------------ |
| `npm run dev`     | Start the dev server with hot reload |
| `npm run build`   | Type-check and build to `dist/`      |
| `npm run preview` | Serve the production build locally   |
| `npm run lint`    | Run ESLint                           |

## Project structure

```
src/
  main.tsx            routes and top-level providers
  App.tsx             bills / reps screen
  api.tsx             every backend call (the Requests object)
  config.ts           API base URL
  providers/          Auth, Bill, Member, Screen contexts
  components/         UI, grouped by feature (Bill, Rep, Feed, WhatsMoving, SideBar)
  auth-components/    sign-in, register, Turnstile
  hooks/  utils/  constants/  types.ts
  styles/             SCSS partials (_tokens.scss holds design tokens)
  content/            privacy policy and terms (Markdown)
docs/                 privacy plan, progress page
```

## Privacy

Votes and messages count as political opinions, so the app treats them as sensitive data. The browser stores only a user's id, username and email-verified flag, plus public rep lists. Addresses, districts and vote history never go into browser storage. The session is an httpOnly cookie set by the backend. See [`docs/privacy-plan.md`](docs/privacy-plan.md).

## Deployment

Each push to `main` triggers GitHub Actions (`.github/workflows/deploy.yml`). The workflow builds the app with `VITE_API_URL=https://api.delegatorus.org` and deploys `dist/` to a Cloudflare Worker (`wrangler.jsonc`) serving delegatorus.org. **Every push to `main` goes live.**
