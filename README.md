# HorseGPT

**What it is:** Equine-industry AI platform.

**Status:** building
**Started:** 2026-02-04
**Code:** this repo, `develop` branch: https://github.com/mysuperandyh-design/horsegpt

## The code (develop branch)
Answers for barrel racers with a source on every number, a referral ledger paid in USDC through Yalls Cash, and a self-improvement loop built in. Runs on any AI model.

- What each part is and where it stands: `docs/AREAS.md`
- What's done and next: `docs/STATUS.md`
- Rules for any AI working here: `AGENTS.md`
- Run it: Node 24+, then `npm test`, `npm run test:db`, `npm run evals -- --set sample --dry`, `npm run stop-point "<step>"`

## Thesis
<!-- Three sentences. Why this wins. -->

## Kill criteria
<!-- If you can't write these, say so out loud. Empty is a real answer; a fake one isn't. -->
-
-

## Open questions
- Where do the ~200k equine contacts live? They feed insurance and Yalls too, so
  filing them under HorseGPT is the same category error as the vendor folders.
- Is the GitHub folder from the old tree moving to a repo, and where?
- Google Drive folder — keep, archive, or is Drive just a sync target?

## Where the old folders went
| Old | New |
|---|---|
| `GitHub` | a repo. Code doesn't live in Documents. |
| `Supabase` | `04-ops/vendors/supabase.md` |
| `Vercel` | `04-ops/vendors/vercel.md` |
| `Godaddy` | `04-ops/vendors/godaddy.md` |
| `Google Drive` | undecided — see open questions |
| `AI` | prompts → repo. agent design → `03-product/` |
| `Ideas/Planning` | `00-inbox/` raw → `02-strategy/` if it survived |
| `Systems and Processes` | `04-ops/runbooks/` |
| `Business Departments` | `04-ops/` + `05-legal-finance/` |

Folder meanings: `_system/CONVENTIONS.md`
