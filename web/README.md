# HorseGPT web app (wave 1)

Next.js app: invite-only sign-up, chat with sourced answers, horse and pedigree lookup, member pages.
The Rust API in `../backend` is not used by this app and is left unchanged.

## Where things live
- Database changes: `supabase/migrations/` (Supabase project "HorseGPT APP", schemas `horsegpt` and `horsegpt_lockbox`).
  Every table has row-level security; `scripts/rls-test.mjs` checks it as a signed-in member.
- Horse registry lookup (read-only, separate database): `supabase/registry/` holds the exact change and its undo.
- Settings: names in `.env.example`. Values live only in the Vercel project's environment settings.

## Checks (run on every pull request by `.github/workflows/web-ci.yml`)
- `npm run lint`, `npm run typecheck`, `npm run build`
- `npm run test:db` against Postgres (`DATABASE_URL=... APPLY_MIGRATIONS=1`)
- `npx playwright test`: click-through and accessibility tests against a local Supabase stack
  (`supabase start`) with `scripts/mock-services.mjs` standing in for the AI model and the registry.

## Design and screens
- Look: "Quiet Barn" (white page, cream sidebar, Inter, teal only for the main action and links). Colors live in `app/globals.css` (`@theme`).
- Shared parts for every screen: `components/ui` (Button, Chip, Card, EmptyState, ErrorState, Skeleton, Tabs, SourceChip/SourceList, PageHeader, Avatar, Badge, Icon).
- The signed-in frame (sidebar, phone drawer, tab bar, top bar): `components/shell`. New places go in `components/shell/nav.ts`.
- Screenshots and axe checks without a Supabase: run `scripts/mock-supabase.mjs` and `scripts/mock-services.mjs`, build and start the app
  pointed at them, then `node scripts/screens.mjs` (see the comments at the top of each file). Dev only.
  `scripts/screens-r2.mjs` does the same for the horse, profile, join, setup, invite and plans screens (sample data in `scripts/mock-data-r2.mjs`).

## Data that is not built yet
- Screens read new backend pieces through typed functions in `lib/data/` (horses, profiles, people, follow, setup, invites, plans).
  Each one returns an empty result when its table or database function does not exist yet, so the screen shows its empty state.
- Profile setup questions: `lib/setup-questions.ts` (copied from the design-reset question tree).


## Barn and horse care (Today, health, calendar, areas)

- Screens: `/today`, `/care` and `/care/[horseId]?tab=vet|vaccines|deworming|farrier|dental|feed|files`, `/calendar?view=month|week|list&d=YYYY-MM-DD&horse=..&area=..`, `/areas`, `/areas/[slug]`.
- The horse page can mount the health tabs itself: `<CareView horse={horse} tab="vaccines" basePath="/horses/ID/health" />` from `components/care/care-view.tsx`.
- The 21 areas (features, calendar items, helper questions) are in `lib/areas.ts`, copied from `design-reset/directions/management-areas.json`. Helper questions for real horses are in `lib/helper-questions.ts`; `lib/helper-pick.ts` picks what to ask next (due items first, then what is missing).
- All reads and writes go through `lib/data/care.ts` and `lib/data/calendar.ts`. A read returns `{ rows, failed }` and is empty on any error; a table that does not exist yet counts as empty, not failed.
- Tables they expect (horsegpt schema): `animals` and `profiles` (exist), `care_records`, `calendar_items`, `reminders`, `helper_questions`. Columns are listed at the top of each data file.
- Time zone: the screens set a `tz` cookie from the phone (`components/care/tz-cookie.tsx`); until then `America/Chicago`.
- Screenshots: `MOCK_SUPABASE_PORT=4011 node scripts/mock-supabase.mjs` (sample barn in `scripts/mock-care.mjs`; `GET /__care?mode=empty|big|fail` switches it), start the app against it, then `OUT=... PREFIX=r3 node scripts/screens-care.mjs`.

## Smart uploads and results
- Members add papers, PDFs, photos and videos with the + in chat. `app/api/uploads` stores them in the private `records`
  bucket (`<user id>/<upload id>/...`), reads them with the AI model (`lib/extract/core.ts` holds the schema, the masking of
  addresses and phone numbers, and the matcher), checks the registry and our results, and returns one question at a time.
  Nothing is saved until the member answers; `app/api/uploads/[id]` saves.
- Pages: `/records/[horseId]` (sections in `components/records`, also for the horse page), `/results`, `/events`, `/uploads`.
- Data access: `lib/data/uploads.ts` and `lib/data/results.ts`. The comments at the top list the tables, columns, bucket
  and function they expect; until those exist the pages show a plain "not switched on yet" state.
- `npm run test:unit` checks the extraction parser and matcher on the worked example in `tests/fixtures`.
- Screens: `node scripts/screens-uploads.mjs [name]` (same mock setup as above).

## Community (group b): fundraisers, jobs, rescue, meet horse people, show games

- **Where:** `/community` (in the nav as Community). Screens in `app/(app)/community/`, parts in `components/community/`,
  reads and writes in `lib/data/community.ts`, server actions in `app/(app)/community/actions.ts`.
- **Data:** `supabase/migrations/20261216320000_horsegpt_community.sql` (needs the backend migrations first). Every table has
  forced row-level security, nothing for signed-out visitors. Test it with `supabase/test/rls_community.mjs`.
- **Fundraisers:** a farm, rescue or club page starts one; members give through Stripe Checkout in **test mode only**
  (`STRIPE_SECRET_KEY` must start with `sk_test_`; otherwise the page says payments aren't switched on). `STRIPE_API_BASE`
  can point at the local stand-in. The gift is marked paid only after the server checks the Checkout session.
- **Jobs** and **rescue/rehoming:** post, filter, save, reply or ask (stored in-app), mark filled or adopted.
- **Meet horse people:** ride buddies for every member (under-18s show as initials). Dating is **adults only**: hidden from
  and to accounts under 18, and needs an "I am 18 or older" tick. Waves are mutual; block and report reuse the safety parts.
  "Message" links go to `/messages/new?to=…` (from the messages work).
- **Games:** fan judging (score each run, compare once results are official) and a fantasy stable (5 picks, 100 points;
  scoring in `lib/fantasy.ts`, tests in `tests/unit/fantasy.test.mjs`).
- **Try it without Supabase:** `node scripts/mock-supabase.mjs` (sample world in `scripts/mock-b.mjs`, reset with
  `/__community?mode=normal|empty|fail|minor`), start the app with `STRIPE_SECRET_KEY=sk_test_mock
  STRIPE_API_BASE=<mock url>`, then `E2E_MOCK_SUPABASE=<mock url> npx playwright test tests/e2e/community.spec.ts`
  and `node scripts/screens-b.mjs` for screenshots.
