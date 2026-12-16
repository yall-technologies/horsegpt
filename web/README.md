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
- `npm run test:contract` (same database, after test:db): every table, view, function, argument name, column and grant
  the code in `lib/` and `app/` uses must exist in the migrated schema (`scripts/contract-check.mjs`; files another
  thread is still rewiring are listed as "pending" and don't fail it until removed from its PENDING list)
- `npx playwright test`: click-through and accessibility tests against a local Supabase stack
  (`supabase start`) with `scripts/mock-services.mjs` standing in for the AI model and the registry.
  Before the tests, `tests/e2e/global-setup.ts` makes the seeded test member (see "Adding a flow test").
- `npm run test:mock` (same database): `scripts/mock-schema.json` matches the migrations, and the screenshot mock
  answers every function and table the app calls with the backend's names and shapes (`scripts/mock-check.mjs`).

## Design and screens
- Look: "Quiet Barn" (white page, cream sidebar, Inter, teal only for the main action and links). Colors live in `app/globals.css` (`@theme`).
- Shared parts for every screen: `components/ui` (Button, Chip, Card, EmptyState, ErrorState, Skeleton, Tabs, SourceChip/SourceList, PageHeader, Avatar, Badge, Icon).
- The signed-in frame (sidebar, phone drawer, tab bar, top bar): `components/shell`. New places go in `components/shell/nav.ts`.
- Screenshots and axe checks without a Supabase: run `scripts/mock-supabase.mjs` and `scripts/mock-services.mjs`, build and start the app
  pointed at them, then `node scripts/screens.mjs` (see the comments at the top of each file). Dev only.
  `scripts/screens-r2.mjs` does the same for the horse, profile, join, setup, invite and plans screens (sample data in `scripts/mock-data-r2.mjs`).

## Adding a flow test
Flow tests are short Playwright specs in `tests/e2e/flows/<flow>.spec.ts` that walk one member journey as the seeded
test member, on the phone (Pixel 7) and laptop projects, with an axe check on each screen.

- The seed: `tests/fixtures/seed.ts` makes `e2e.member@example.test` (password `test-password-1234`; override with
  `E2E_MEMBER_EMAIL` / `E2E_MEMBER_PASSWORD`) with one horse, a care record, a calendar item, an upload and a result
  (names in `SEED_MEMBER`). It runs before every `npx playwright test` (global setup) and is safe to run again.
  It writes through `TEST_DATABASE_URL` (default: the local Supabase database on 127.0.0.1:54322).
  By hand: `node scripts/seed-test-member.mjs`.
- The helper: `tests/e2e/flows/member.ts`. Import `test` and `expect` from it and every test starts signed in:

  ```ts
  import { test, expect, SEED_MEMBER, checkA11y, openPlace } from "./member";

  test("see my horse", async ({ page }) => {
    await openPlace(page, "Horses");
    await expect(page.getByText(SEED_MEMBER.horse)).toBeVisible();
    await checkA11y(page);
  });
  ```

  `signInAsMember(page, next)` signs in by hand (for tests that start signed out), `openPlace(page, "Calendar")`
  uses the sidebar on a laptop and the menu on a phone, and `pageAlert(page)` finds an error message (not Next's
  route announcer). Use the seeded rows; anything a test makes should carry a unique name (`Date.now()`).
- Run one flow: `npx playwright test tests/e2e/flows/my-horse.spec.ts`.
- Record it: `node scripts/record-flow.mjs my-horse <out-folder> [phone|laptop|both]` runs the spec with video on at
  390x844 (phone) and 1440x900 (laptop) and copies `my-horse-phone.webm` / `my-horse-laptop.webm` to the folder.
  Video needs Playwright's ffmpeg (`npx playwright install ffmpeg`).
- Without Docker (no `supabase start`): `node scripts/local-stack.mjs --reset` serves the Supabase auth, REST and
  storage APIs on :54321 from a plain Postgres with every migration applied (`LOCAL_DB_URL`, default
  `postgresql://postgres@127.0.0.1:55433/horsegpt_e2e`; keys `local-anon-key` / `local-service-key`). Test use only.
  Point the app at it (`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-anon-key`)
  and the seed at the same database (`TEST_DATABASE_URL`).
- Another browser: `PW_EXECUTABLE_PATH=/usr/bin/google-chrome npx playwright test` uses an installed Chrome.

## Data that is not built yet
- Screens read new backend pieces through typed functions in `lib/data/` (horses, profiles, people, follow, setup, invites, plans).
  Each one returns an empty result when its table or database function does not exist yet, so the screen shows its empty state.
- Profile setup questions: `lib/setup-questions.ts` (copied from the design-reset question tree).


## Barn and horse care (Today, health, calendar, areas)

- Screens: `/today`, `/care` and `/care/[horseId]?tab=vet|vaccines|deworming|farrier|dental|feed|files`, `/calendar?view=month|week|list&d=YYYY-MM-DD&horse=..&area=..`, `/areas`, `/areas/[slug]`.
- The horse page can mount the health tabs itself: `<CareView horse={horse} tab="vaccines" basePath="/horses/ID/health" />` from `components/care/care-view.tsx`.
- The 21 areas (features, calendar items, helper questions) are in `lib/areas.ts`, copied from `design-reset/directions/management-areas.json`. Helper questions for real horses are in `lib/helper-questions.ts`; `lib/helper-pick.ts` picks what to ask next (due items first, then what is missing).
- All reads and writes go through `lib/data/care.ts` and `lib/data/calendar.ts`. A read returns `{ rows, failed }` and is empty on any error; a table that does not exist yet counts as empty, not failed.
- Backend they use (horsegpt schema, `supabase/migrations/20261216130000_horsegpt_barn_care.sql`): `my_care_horses`, `care_record_add` into `care_records`
  (costs also go to `expenses`), `care_helper_asks`, `calendar_events` with `calendar_range`, `calendar_complete` and `calendar_set_reminders`. The mapping is at the top of each data file.
- Time zone: the screens set a `tz` cookie from the phone (`components/care/tz-cookie.tsx`); until then `America/Chicago`.
- Screenshots: `MOCK_SUPABASE_PORT=4011 node scripts/mock-supabase.mjs` (sample barn in `scripts/mock-care.mjs`; `GET /__care?mode=empty|big|fail` switches it), start the app against it, then `OUT=... PREFIX=r3 node scripts/screens-care.mjs`.

## Smart uploads and results
- Members add papers, PDFs, photos and videos with the + in chat. `app/api/uploads` stores them in the private `records`
  bucket (`<user id>/<upload id>/...`), reads them with the AI model (`lib/extract/core.ts` holds the schema, the masking of
  addresses and phone numbers, and the matcher), checks the registry and our results, and returns one question at a time.
  Nothing is saved until the member answers; `app/api/uploads/[id]` saves.
- Pages: `/records/[horseId]` (sections in `components/records`, also for the horse page), `/results`, `/events`, `/uploads`.
- Data access: `lib/data/uploads.ts` and `lib/data/results.ts` (backend: `upload_create`, `my_uploads`, `uploads.animal_id`,
  `app_runs` for the member's own runs, shared `results` and `events`). A saved upload opens on the horse page (`/horses/a-<id>`).
  The review the app reads is sent back by the phone with the answers: the backend has no place to keep it yet.
- `npm run test:unit` checks the extraction parser and matcher on the worked example in `tests/fixtures`.
- Screens: `node scripts/screens-uploads.mjs [name]` (same mock setup as above).

## People: shared ownership and roles
- Every horse, farm and business page has two lists: Owners (shares add to 100%) and Working with (trainer, rider, barn, breeder...).
  Anyone can be a person or a business. Who someone is and what they can do (Full owner, Can edit, Can add records, Can view) are kept apart.
- Screens: horse `?tab=people`, `/horses/[id]/people/new|[line]|shares|sell|history`, `/profiles/[slug]/people` (team, horses),
  `/profiles/[slug]/people/new|[line]|history`, `/profiles/[slug]/claim`, `/needs-you`. Chat can link to `/horses/[id]/people/shares?said=..&buyer=..&pct=..&from=<line>`.
- Words and rules: `lib/people.ts`. Reads: `lib/data/page-people.ts`; writes: `lib/data/people.ts`. The comments at the top list every table
  and function they expect (draft model: project files `ownership-roles/people_model.sql`, not applied). Until they exist the screens say "not switched on yet".
- Screens: `/__r5?mode=normal|empty|fail|before&sale=0|1` on the mock Supabase switches the sample data (`scripts/mock-data-r5.mjs`),
  then `BASE_URL=.. MOCK_SUPABASE=.. OUT=.. node scripts/screens-r5.mjs`.
## Community records (trust levels, claims, audits, producers, sires)
- Plan: `community-records-plan-2026-12-16` (T1 to T5 trust, Pending to Official after 14 days, one-field claims, earned rights). Records are free; nothing here checks a plan.
- Pages: `/trust` (what the labels mean), `/claims` and `/claims/[id]` (my reports, added results, my trust), `/audit`, `/producer`,
  `/add-results?how=photo|pdf|csv|typed`, `/sires` and `/sires/[key]`.
- Parts: `TrustChip` and `RecordStatusTag` in `components/records/trust-chip.tsx` (shown on results, record lines, sire and dam);
  `WrongButton` ("This is wrong" sheet) in `components/community/wrong-sheet.tsx`. Photo and PDF use the smart uploads review (`UploadSession`).
- Rules in `lib/community-core.ts`; CSV reading and column mapping in `lib/csv-results.ts` (unit tests in `tests/unit/community.test.mjs`).
- Data: `lib/data/community.ts`, with every assumed table, view, function and storage path listed at the top. Writes go through `app/api/claims` and `app/api/community/results`.
- Screens: sample data in `scripts/mock-data-r6.mjs` (`GET /__r6?mode=normal|empty|missing|fail|new` on the mock), then `node scripts/screens-r6.mjs [name]`.
## Admin, support and safety (wave R7)
- Admin (`/admin`): overview (real counts only), members (`/admin/members`, `/admin/members/[no]`: hold, ban, restore with a reason; correct inviter),
  invites, reports (decide with a reason; decision log), support tickets and ready-made replies, data requests, answer test (runs, failures, questions),
  knowledge sources, AI models and cost, audit log. `app/(app)/admin/layout.tsx` checks admin status on the server; every page and action checks again.
- Members: public `/help` (search), `/support` (hub and tickets), `/support/new` (contact form, keeps a draft on the phone), `/support/[id]`,
  `/support/data` (instant JSON download, export, correct, hide, delete requests), `/safety` (report outcomes, block list).
- Data: `lib/data/admin.ts`, `admin-moderation.ts`, `admin-quality.ts`, `support.ts`. The top of each lists the tables and functions it expects;
  missing ones show "not switched on yet".
- Screens: `GET /__r7?on=1` on the mock turns on the sample data in `scripts/mock-data-r7.mjs`; `node scripts/screens-r7.mjs` takes the shots.
## Social: feed, posts, messages, notifications
- Screens: `/feed` (Following and Everyone), `/feed/new` (photos or video, tag a horse, page or event, choose who sees it;
  `?result=ID` shares a result), `/feed/[id]` (comments, reactions in plain words, report), `/messages` (inbox and Requests),
  `/messages/[id]` (Report and Block always at the top), `/messages/new` (`?q=`, `?member=NO`, `?profile=SLUG`), `/notifications`.
- Safety: a first message from someone the recipient doesn't follow lands in Requests (accept, decline, block or report). Same rule for every age.
- Data: `lib/data/social.ts` and `lib/data/messages.ts` list the tables, bucket (`social`) and functions they expect; until those exist the
  screens show "not switched on yet". Actions are in `lib/data/social-actions.ts`; posts with files go to `app/api/posts` (same pattern as uploads).
- Screens: sample data in `scripts/mock-data-r8.mjs` (`GET /__r8?mode=empty|missing|fail`), then `node scripts/screens-r8.mjs`.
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
## Race picks, cattle and stock, for sale, HorseGPT for your business (group E)
- Screens: `/racing` (races and `?tab=leaders`), `/racing/new` (type, paste or read a CSV), `/racing/[cardId]` (the field with each
  horse's past results from our own results tables, your pick, members' picks, results); `/stock`, `/stock/new`,
  `/stock/[id]?tab=use|health|details`; `/featured` (for sale, featured first) and `/featured/return`; `/business`; `/admin/business`.
- HorseGPT doesn't take bets: picks are points only (`lib/race-picks.ts`: win 5, place 3, show 2, exacta in order 10) and no
  betting links anywhere.
- Stock is its own table (`stock_animals`), not `animals`: horse lists read `animals` without a species filter.
  Rest warnings (`lib/stock-use.ts`): over the animal's "most runs a day" (default 8) or 3 days in a row.
- Featured listings: `featured_kinds` says which tables can be featured and the price (7 days $5, 30 days $15);
  other listing types (jobs, rescue, auctions) add one row there and call `featured_active(kind)` + `sortFeaturedFirst()`
  (`lib/featured.ts`). Payment is Stripe Checkout, TEST mode only (`STRIPE_SECRET_KEY` must start with `sk_test_`;
  otherwise "Payments aren't switched on yet"). Expiry: `featured_until > now()`; `featured_expire()` tidies old rows.
- Enquiries are saved in `business_enquiries` and copied into a support ticket.
- Data: `lib/data/racing.ts`, `stock.ts`, `featured.ts`, `business.ts`; migration `20261216340000_horsegpt_racing_cattle_ads.sql`
  (needs the backend migrations); row security test `supabase/test/rls_e.mjs`.
- Checks: `npm run test:unit`; `tests/e2e/e.spec.ts` (four flows, phone and laptop). Screens: `scripts/screens-e.mjs`
  (sample data `scripts/mock-e.mjs`, `GET /__e?mode=normal|empty|fail`, `/__e_admin?on=1`); recordings: `scripts/videos-e.mjs`.

## Barn team, assigned chores, reminders, phone calendar (wave 2, group a)
- `/barn/team` (tabs Team, Chores, Assigned to me; invite accept page at `/barn/join/[code]`), `/reminders`, and the "Phone calendar link" card on `/settings`. Data functions: `lib/data/barn-team.ts`; pure words and rules: `lib/barn-team.ts`.
- Backend (all in `20261216130000_horsegpt_barn_care.sql`, no new migration): `my_barns`, `barn_team`, `care_invite_create/peek/accept`, `barn_member_update/remove`, `calendar_events.assignees`, `my_reminders`, `reminder_dismiss`, `calendar_set_reminders`, `calendar_feed_create/revoke`.
- Invites: the owner or a manager makes a link and sends it themselves (HorseGPT does not email it). It works once, only for the invited email, for 7 days.
- Checklists have no assignee column, so assigning a checklist makes a barn calendar item (`kind chore`, `source_table checklists`) with the assignees.
- Email reminders: `GET /api/cron/reminders` with `Authorization: Bearer <CRON_SECRET>` reads `reminders_email_batch`, sends with Resend only when `RESEND_API_KEY` and `EMAIL_FROM` are set (otherwise it only returns the count and leaves them due), then calls `reminders_mark_sent`. There is no `vercel.json`, so schedule it yourself: in Vercel add `{ "crons": [{ "path": "/api/cron/reminders", "schedule": "*/15 * * * *" }] }` to a new `vercel.json` (Vercel sends the `CRON_SECRET` as the Bearer token), or call it from any scheduler. `care_tick()` (database job) must also run every 5 minutes to make reminders due.
- Phone calendar link: the secret URL is `<project>/functions/v1/calendar-feed?token=...` (edge function `supabase/functions/calendar-feed`, deployed with `--no-verify-jwt`). It is shown once when made.
- Tests: `tests/unit/barn.test.mjs`, `tests/e2e/w2a.spec.ts`; screenshots `scripts/screens-w2a.mjs` with sample data in `scripts/mock-w2a.mjs`.
