# Rules for any AI working in this repo

These hold for Claude, Cursor, Grok, Codex or anything else. Kinnon's own words win over this file.

## Where and how
- Work only in this clone: `~/Projects/horsegpt-app` on Kinnon's Mac. Never in a cloud workspace, never inside Google Drive or iCloud.
- One AI changes this repo at a time. Check `git log -3` and `git status` before starting; if someone else's work is half done, stop and ask.
- Work on the `develop` branch or a branch off it. Never push to `main`.
- Every change is a real git commit. Commit small. Run `npm test` before every commit.

## Never without Kinnon's yes
- Changing any live database, deploying, stopping his running jobs, spending money, creating accounts, changing keys.
- Database changes go to the `supabase-backend` repo as a reviewed pull request, never straight to the live project.

## Secrets
- No secret ever goes in a file in this repo. Real values live in 1Password and `.env.local` (ignored by git).
- Never copy, repeat or log a secret, even one you find in a chat or a file. A database password was pasted into a chat on Nov 23, 2026; don't repeat it.

## Code
- Any AI model must work. Never hard-code one company's model or SDK. Models are chosen in settings (`HGPT_MODEL_*`).
- Core packages have no outside dependencies and run with plain `node` (Node 24+). Keep it that way unless a decision record says otherwise.
- Money is whole cents. Commissions pay in USDC through Yalls Cash, never from Stripe.
- No fact without a source. Answers cite the data. Docs cite where a number came from.
- Test data is clearly labeled TEST and uses made-up names.

## The loop after every step
1. `npm test` and `npm run test:db` pass.
2. `npm run stop-point "<step>"` writes a report in `docs/stop-points/`.
3. Write one line in `docs/LESSONS.md`. If a lesson can be a test, make it a test.
4. Update `docs/AREAS.md` and `docs/STATUS.md`.
