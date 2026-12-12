# 0003. Referral ledger, paid in USDC through Yalls Cash

Date: 2026-12-12. Made by: Claude, from Kinnon's Dec 12 correction. Commission numbers are a draft.

## Facts from Kinnon (Dec 12, 2026)
- Yall Technologies owns the software and leases it to Yalls AI. HorseGPT is inside Yalls.
- Commissions are not paid from Stripe. They are paid through wallets and stablecoins (USDC) in Yalls Cash.

## Decision
- The ledger is append-only: lines are never edited or deleted, in the code and in the database.
- A person's referrer is set once. No self-referral, no loops, no commission on your own purchase or with the earner's own card or wallet.
- Commission is figured on net (after refunds, chargebacks, fees and tax), waits 30 days, and is taken back in step with any refund.
- The ledger drafts a monthly USDC payout (1 cent = 10,000 USDC base units). It never sends money. A person approves the draft, Yalls Cash sends it, and only confirmed sends are written back.
- Payouts need a W-9 or W-8 and a valid wallet address.
- Until the affiliate agreement, comp plan and income disclosure are approved by counsel, payouts are off and people see referral counts only, no dollars.

## Draft numbers (not approved)
Pool of one third of net, split 40/30/20/10 over four levels, level 1 paid in cash and deeper levels held, $20 minimum payout. These come from the Dec 12 improved plan. Kinnon and the lawyer set the real ones; they become a new rules version, and old sales keep the rules they were made under.

## Not done here
The SQL in `db/migrations/0001_referral_ledger.sql` is tested on a throwaway local database only. It goes to the `supabase-backend` repo as a pull request after Kinnon's yes.
