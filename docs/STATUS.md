# Status

Updated 2026-12-12 (Dec 11 evening Mountain Time) on the `develop` branch.

## Done
- Any-model AI layer with backups, price list and a hard monthly cap (`packages/ai`).
- Referral ledger: write-once referrals, append-only lines, refunds taken back, 30-day wait, USDC payout drafts, counts-only view until the program is approved (`packages/ledger`). Database rules for it, tested on a throwaway local Postgres (`db/`).
- Answer engine: answers only from data, every number checked against its source, "not in our data" instead of guessing (`packages/answers`).
- Answer test, grading sheet, scorecard, launch gates and locks (`packages/evals`, `evals/`).
- Council with nine seats plus a chair, any model per seat (`packages/council`, `scripts/council.ts`).
- Stop point script that runs all of it and writes a report (`scripts/stop-point.ts`). First report: `docs/stop-points/2026-12-12-core-packages.md`.

## Next
- Web app with chat, user dashboard and admin dashboard (`apps/web`), after Kinnon OKs installing Next.js and React.
- Connect the answer engine to the real data search view.
- First real council run, after a model key and spending cap are set.

## Waiting on Kinnon
See `docs/AREAS.md`. In order: lawyer, who owns the code and collects the money, own-event data inventory, commission rules, price.

## Not touched
No live database, no deploy, no running job, no account or key, no money.
