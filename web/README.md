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

## Riding tools (goals, arena designer, units, lesson horses, weather, foal colors)
- Screens: `/goals`, `/arena`, `/arena/[id]`, `/arena/[id]/print`, `/lesson-horses`, `/weather`, `/genetics`, `/settings`
  (units and barn location). Today shows a weather card and a goals card; All areas has a "Riding tools" row of cards.
- Tables (migration `supabase/migrations/20261216300000_horsegpt_riding_tools.sql`, owner-only RLS, nothing for anon):
  `member_settings`, `goals`, `goal_logs`, `arena_layouts`, `horse_limits`, `horse_uses`. `npm run test:db` also runs
  `supabase/test/rls_riding.mjs`. Reads and writes go through `lib/data/riding.ts`; missing tables show "not switched on yet".
- Pure logic with unit tests: `lib/units.ts` (also used by care records), `lib/goals.ts` (progress, streaks, badges),
  `lib/workload.ts`, `lib/arena.ts` (distances, strides, cloverleaf and jump templates), `lib/genetics.ts`, `lib/weather-core.ts`.
- Weather is US only, from api.weather.gov (no key; cached 15 min, places a day). ZIP or town lookup uses OpenStreetMap
  Nominatim with attribution. Env names: `WEATHER_API_BASE`, `GEOCODE_API_BASE` (point at the mock in tests),
  `WEATHER_CACHE_SECONDS` (0 for screenshot runs).
- Dev: sample rows in `scripts/mock-riding.mjs` (`/__riding?empty=1|missing=1`, `/__weather?mode=hot|cold|down`).
  Screens: `OUT=... PREFIX=md node scripts/screens-d.mjs`; videos: `OUT=... node scripts/videos-d.mjs` (needs ffmpeg).
  E2E: `tests/e2e/d.spec.ts`.
