# Every area of HorseGPT

One line per area: what it is, where it lives, and where it stands. Updated at every stop point.
Status words: **built** (code and tests pass), **next** (being built), **waiting** (needs a decision from Kinnon), **later**.

| # | Area | What it does | Where | Status |
|---|---|---|---|---|
| 1 | AI layer | Talks to any AI model. Picks the model per job from settings, falls back when one fails, stops at the monthly spending cap. | `packages/ai` | **built** |
| 2 | Answer engine | Finds real data for a question, has the model answer only from it, checks every number against the source, and says "not in our data" instead of guessing. | `packages/answers` | **built** (needs the real data search, area 4) |
| 3 | Answer test (evals) | The 100-question test, the grading sheet for a person, the scorecard and launch gates, and locks so fixed mistakes stay fixed. | `packages/evals`, `evals/` | **built** (needs 100 real questions) |
| 4 | Data | Real results the answers come from: own events (yalls-events), PRCA pipeline, the yalls-data warehouse. Read through one search view. | `supabase-backend`, `yalls-data`, `prca-pipeline` repos | **waiting**: own-event data inventory and data licenses (decision 3) |
| 5 | Referral ledger | Who referred whom (set once), commission lines that can't be edited, refunds taken back, 30-day wait, payout drafts in USDC. | `packages/ledger`, `db/migrations/0001` | **built** as code and a tested proposal; **waiting**: commission rules and lawyer (decisions 1, 4) |
| 6 | Payouts | Sends approved payout drafts as USDC through Yalls Cash wallets on Base. A person approves every batch. | `yall-technologies/yalls-cash` repo | **later**: after the lawyer and comp plan; ledger already produces the drafts |
| 7 | Accounts and sign-in | Supabase sign-in, one account across Yalls. | `supabase-backend` | **next** |
| 8 | Subscription billing | The $30 a month plan (price is decision 6). | web app | **waiting**: price and who collects it (Yall A.I. LLC or Yall Technologies) |
| 9 | Web app | Chat with sources, user dashboard, admin dashboard. HorseGPT sits inside Yalls. | `apps/web` | **next**: needs your OK to install Next.js and React |
| 10 | User dashboard | Questions asked, saved answers, referral counts (no dollars until the program opens). | `apps/web` | **next** |
| 11 | Admin dashboard | Scorecard, answer test history, AI cost this month, held-back answers, data freshness, ledger totals. | `apps/web` | **next** |
| 12 | Self-improvement loop | Stop point after each step: tests, answer test, council review, lesson written down, how-to gets shorter. | `scripts/stop-point.ts`, `packages/council` | **built** (council needs a model key to run for real) |
| 13 | Security | Secrets in 1Password only, database rules that block edits and outside writes, read-only keys for search. | everywhere | ongoing; the Nov 23 password leak still needs rotating (your step) |
| 14 | Legal and company | Who owns the code (Yall Technologies, leased to Yalls AI), affiliate agreement, comp plan, income disclosure, privacy policy. | lawyer | **waiting**: decisions 1 and 2 |
| 15 | Go-to-market | First channel and launch list. | plan | **waiting**: decision 8 |

## How the pieces connect

```
question -> answer engine -> data search (read-only) -> evidence
                          -> AI layer (any model)    -> answer with sources, or "not in our data"
sale -> referral ledger -> 30-day wait -> payout draft -> person approves -> Yalls Cash sends USDC
every step -> stop point -> tests + answer test + council -> lesson -> next step
```
