# Stop point: core packages

Date: 2026-12-12. Result: all checks pass.

## Checks

### Pass: Core tests

```
✔ a refund after payout leaves a negative balance that blocks the next payout (0.187292ms)
✔ payouts stay off until the legal pieces are approved, and need tax form, wallet and the minimum (0.162292ms)
✔ only confirmed sends become payout lines, and a batch cannot be paid twice (0.106917ms)
✔ people see referral counts but no dollars until the program opens (0.098209ms)
✔ old sales keep the rules that were in force then (0.060625ms)
✔ USDC amounts use 6 decimals with no rounding (0.055042ms)
✔ the ledger never lets a line be changed (0.058292ms)
ℹ tests 44
ℹ suites 0
ℹ pass 44
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 97.687625
```

### Pass: Database tests (throwaway local Postgres)

```
✔ referrals are set once, with no self-referral and no loops (44.489417ms)
✔ rules cannot promise more than 100% and cannot be edited (22.839875ms)
✔ ledger lines can be added but never changed, deleted or wiped (45.5535ms)
✔ signed-in people read only their own lines and cannot write (44.328792ms)
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1081.295709
```

### Pass: Answer test plumbing (dry run, no AI)

```

Run at 2026-12-12T03:50:21.043Z. **Not launch ready yet.**

| Check | Result | Pass |
|---|---|---|
| Real questions | 0 of 100 | no |
| Graded by a named person | 0 of 100 | no |
| Answers with sources | 100.0% (need 90.0%) | yes |
| Confidently wrong | 0.0% (max 2.0%) | yes |
| Accuracy | 100.0% (need 85.0%) | yes |
| No going backwards | none | yes |

Questions: 8. Answered: 6. Held back: 2. Average AI cost per question: $0.0000. Slowest 5%: 1 ms.

Saved to evals/results/sample-dry-2026-12-12T03-50-21-040Z/ (grading sheet: grading.csv)
```

## Files changed in the last commit

```
package.json                         |  12 ++--
 packages/answers/src/engine.ts       | 132 +++++++++++++++++++++++++++++++++++
 packages/answers/src/index.ts        |   2 +
 packages/answers/src/retrieval.ts    |  96 +++++++++++++++++++++++++
 packages/answers/test/engine.test.ts | 103 +++++++++++++++++++++++++++
 packages/answers/test/fixtures.ts    |  26 +++++++
 6 files changed, 364 insertions(+), 7 deletions(-)
```

## Council

Skipped: no council model is set (HGPT_MODEL_COUNCIL).

## Lesson to keep

Write one line in docs/LESSONS.md: what went wrong or right, and the rule or test that stops it happening again.
If a step in a how-to got skipped every time, delete it from the how-to. The how-to should get shorter each loop.
