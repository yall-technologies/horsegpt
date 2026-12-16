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

## Learn (videos, courses, quizzes, news, patterns, Listen)
- Screens: `/learn` (hub), `/learn/videos` (`?q=&discipline=&level=&list=saved|mine&add=1`), `/learn/videos/[id]`, `/learn/courses`,
  `/learn/courses/[slug]`, `/learn/courses/[slug]/[n]`, `/learn/quizzes`, `/learn/quizzes/[slug]`, `/learn/news` (`?kind=&discipline=`),
  `/learn/news/sources` (admins), `/learn/patterns`, `/learn/patterns/new` (`?copy=ID`), `/learn/patterns/[id]`, `/learn/patterns/[id]/edit`.
- Tables: `supabase/migrations/20261216310000_horsegpt_learning.sql` (learn_videos, learn_video_saves, learn_courses, learn_lessons,
  learn_lesson_progress, learn_quizzes, learn_quiz_questions, learn_quiz_attempts, learn_feeds, learn_patterns; function
  learn_quiz_submit). It seeds our own 2 courses, 2 quizzes and 3 sample patterns (not official tests). Members never read the quiz
  answer key (column grants); the function marks answers. Row-security tests: `supabase/test/rls_learning.mjs` (part of `npm run test:db`).
- Data access: `lib/data/learn.ts`. Logic with unit tests (`tests/unit/learn.test.mjs`): `lib/learn/video.ts` (YouTube/Vimeo links,
  privacy-mode players), `feed.ts` (RSS/Atom/podcast headlines, safe feed addresses), `course.ts` (progress, resume), `speech.ts`
  (text for Listen), `arena.ts` (20x40, 20x60 and western arenas, path, circles, caller).
- Videos are links only: players come from youtube-nocookie.com and player.vimeo.com. News shows headline, date and link only, fetched
  by the server (`lib/learn/fetch-feed.ts`, cached 30 min, https and public hosts only). `LEARN_FEEDS_ALLOW_LOCAL=1` is for the tests'
  local feed server only. Listen uses the browser's own speech voice (`components/learn/listen.tsx`), also on chat answers and /help.
- Click-through tests: `tests/e2e/learn.spec.ts` (6 flows, phone and laptop; CI serves sample feeds from `scripts/mock-services.mjs`).
  Without Supabase: `E2E_MOCK_SUPABASE=http://localhost:4011 FEED_BASE=http://localhost:4011/__feeds`.
- Screens: `scripts/screens-learn.mjs` with `scripts/mock-learn.mjs` (`GET /__learn?mode=normal|empty|missing|fail&admin=0|1`).
