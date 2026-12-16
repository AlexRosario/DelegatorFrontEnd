# Delegator frontend

Civic app: users see federal bills and their own members of Congress, vote yes/no on bills, follow bills/topics, and contact reps. Live at delegatorus.org. Backend is the sibling repo `../DelegatorBackend` (Express + Prisma, at api.delegatorus.org).

## Stack
React 19 + TypeScript + Vite 7, react-router 7, MUI 7 + Emotion, SCSS, zod, react-hot-toast, Font Awesome.

## Commands
- `npm run dev` — Vite dev server (localhost:5173; backend expected at localhost:8080)
- `npm run build` — `tsc -b && vite build` (use this to typecheck)
- `npm run lint` — ESLint
- No test suite.

## Layout (`src/`)
- `main.tsx` — providers + routes: `/` What's Moving, `/feed` the Wire, `/bills` main app (`App.tsx`), `/sign-in` (`/home` redirects there), `/register`, `/privacy`, `/terms`
- `App.tsx` — bills/reps screen; `ScreenProvider` toggles `BillSection` vs `RepSection`; sidebar only when signed in
- `api.tsx` — **all** backend calls go through the `Requests` object here
- `config.ts` — `API_BASE_URL` from `VITE_API_URL` (defaults to localhost:8080)
- `providers/` — `AuthProvider` (user), `BillProvider` (paged bill pools, user votes), `MemberProvider` (reps), `ScreenProvider` (current screen)
- `components/` — grouped by feature: `BillComponents/`, `RepComponents/`, `FeedComponents/`, `WhatsMoving/`, `SideBarComponents/`
- `auth-components/` — sign-in page (`SignInPage`), register, Turnstile widget
- `hooks/`, `utils/` (roll-call XML parsing), `constants/` (bill facets, policy terms), `types.ts`
- `styles/` — SCSS partials (`_tokens.scss` holds design tokens), pulled into `App.scss`
- `content/privacy.md`, `content/terms.md` — legal pages; bump `PRIVACY_UPDATED` / `TERMS_UPDATED` in `main.tsx` when they change
- `docs/` — privacy plan and progress page

## Auth and privacy rules
- Session is a JWT in an **httpOnly cookie** set by the backend. Authenticated fetches need `credentials: 'include'`.
- localStorage holds only `{id, username, emailVerified}` and public rep lists. Never store address, district, zip, email or votes on the device. Vote history lives in memory only.
- Votes and messages are political opinions: show them only as aggregates. See `docs/privacy-plan.md`.

## Code style
- Tabs, single quotes (JSX too), print width 120, `bracketSameLine`, one JSX attribute per line.
- There is **no Prettier config** in the repo. Never run prettier with defaults or repo-wide. To format a file you wrote, pass a temp config with: `{"useTabs":true,"singleQuote":true,"jsxSingleQuote":true,"printWidth":120,"bracketSameLine":true,"singleAttributePerLine":true}`.
- Comments explain *why*, not what.

## Deploy
Push to `main` → GitHub Actions (`.github/workflows/deploy.yml`) builds with `VITE_API_URL=https://api.delegatorus.org` and deploys `dist/` to a Cloudflare Worker (`wrangler.jsonc`, SPA fallback). Every push to main goes live.

## Env
`.env.example` lists the vars. Only `VITE_`-prefixed vars reach the client, and they are public. Never put secrets in them.
