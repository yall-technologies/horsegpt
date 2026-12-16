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
