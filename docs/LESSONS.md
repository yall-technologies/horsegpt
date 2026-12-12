# Lessons

One line each: what happened, and the rule or test that keeps it from happening again. Newest first.

- 2026-12-12: GitHub refuses pushes that touch `.github/workflows` unless the token has "workflow" permission. The new CI file waits in `docs/ci/ci.yml` until that permission is added. Rule: check token scopes before moving workflow files.
- 2026-12-12: The database loop check fires before the self-referral check, so either error can come back for "A refers A". Test accepts both; both block it.
- 2026-12-12: Commissions are paid in USDC through Yalls Cash, not Stripe (Kinnon). Rule: read the latest chat history before planning money flows. Locked in decision 0003.
