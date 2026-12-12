# 0004. The self-improvement loop is part of the product

Date: 2026-12-12. Made by: Claude, from Kinnon's AI self-improvement project principles.

## Decision
Every step of the build, and later every release, ends at a stop point (`npm run stop-point "<step>"`):
1. **Tests** run. Nothing moves on with a failing test.
2. **The answer test** runs. The scorecard is the grader: answers with sources at least 90%, confidently wrong at most 2%, accuracy at least 85%, and never worse than the best past run.
3. **The council** (nine seats plus a chair, each seat can use a different model) reviews the change until a round brings nothing new. A blocker can never be waved through. The chair names one thing to delete or simplify.
4. **One lesson** goes in `docs/LESSONS.md`. If it can be a test, it becomes a test. A question that once failed and now passes becomes a lock and must keep passing.
5. **The how-to gets shorter.** Any step that adds nothing gets deleted.

## Launch gate
Launch needs 100 real questions written from real results and graded by a named person, with all gates passing.

## Why
The grade comes from a fixed test, not from how the work feels. The loop can only make the bar higher, never lower.
