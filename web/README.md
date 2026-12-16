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

## Event visits, video, timing files and auctions (group c)
- Screens: `/events/[id]?tab=about|visit|watch` (tickets, visitor info, venue map with pins, live and replay video),
  `/events/new` and `/events/[id]/manage?tab=details|tickets|map|video|timing` (producer tools; approved producers only),
  `/events/live` (live across events), `/auctions?tab=open|bids|mine|ended`, `/auctions/new`, `/auctions/[id]`.
  `/api/auctions/[id]` is the signed-in polling feed for the bid box (every 4 s).
- Tables, functions and the private `event-media` bucket are in `supabase/migrations/20261216330000_horsegpt_events_extra.sql`
  (undo steps at the top). Row security test: `DATABASE_URL=... node supabase/test/rls_c.mjs`.
- Rules live in plain modules with unit tests: `lib/timing-import.ts` (reads CSV, TSV, semicolon and fixed-width timer
  exports; fixtures in `tests/fixtures/timing`), `lib/auction.ts` (minimum next bid, reserve, late-bid extension, outcome),
  `lib/event-media.ts` (YouTube and Vimeo embeds, live status, map pins, ticket checks). Bids are only placed by the
  database function `auction_place_bid`, which checks the same rules again; members cannot insert bids directly.
- Timing files: the producer picks a file, sees the rows read, saves them as draft results, fixes or removes flagged rows,
  types their name to confirm the right to post, then publishes through the existing results publish path. Direct links
  to timer hardware need each maker's API and are not built.
- Paid tickets use Stripe Checkout only when `STRIPE_SECRET_KEY` is a test key (`sk_test_...`); otherwise members see
  "Payments aren't switched on yet". Auctions take no payment: the winner and the seller see each other's member page.
- Closing ended lots: `auction_close_due()` runs every minute through pg_cron when it is installed; a lot page past its end
  also closes it.
- Mock and screens: sample data in `scripts/mock-c.mjs` (`GET /__c?mode=empty|fail|normal`), then
  `OUT=... PREFIX=mc node scripts/screens-c.mjs` and `OUT=... PREFIX=mc node scripts/videos-c.mjs` (one laptop video a flow).
  Click-through tests: `tests/e2e/c.spec.ts` (needs the local Supabase stack, as in CI).
