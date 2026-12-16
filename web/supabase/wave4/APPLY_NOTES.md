# Wave 4 backend: how to apply

Two databases, two files. Nothing here has been run on a live database. The registry reads were checked
read-only on yalls-backend; the app migration was tested on a local Postgres.

## Files

| File | Database | What it adds |
|---|---|---|
| `web/supabase/wave4/registry_wave4_reads.sql` (29 KB) | **yalls-backend** (`wrzrymnfrtfskgvzbkwh`) | Section A: 10 key-gated read functions in `horsegpt_read`, private helpers, 1 private view and 6 private materialized views, a nightly refresh job |
| `web/supabase/wave4/UNDO_registry_wave4_reads.sql` | yalls-backend | Removes all of the above |
| `web/supabase/migrations/20261217050000_horsegpt_wave4_market.sql` (77 KB) | **HorseGPT APP** | Section B: market ads, saves, alerts, inquiries, reviews, featured-ad orders, online auctions, breeding columns, stallion directory, booking requests, breeding board, `listings` storage bucket, every-minute closing job |
| `web/supabase/undo/UNDO_20261217050000_horsegpt_wave4_market.sql` | HorseGPT APP | Removes all of the above |
| `web/supabase/test/rls_wave4.mjs` | local test DB | 15 checks on the app migration |

## Run order

1. **yalls-backend:** after `registry/20261215_horsegpt_read_lookup.sql` (it needs `horsegpt_read.ok()`), run
   `registry_wave4_reads.sql` in one go. It builds the materialized views on the spot. On the live data
   (about 146k sale rows, 410k payout rows, 192k foal rows) this should take about 15–30 s. Then sections 6 and 7
   grant execute to anon and schedule `horsegpt-w4-refresh` (09:30 UTC daily).
   Section 8 (indexes) is commented out. Only run it if `horsegpt_stallion_in_foal` or `horsegpt_sale_results`
   go over about 1.5 s. Use `create index concurrently`, one statement at a time, outside a transaction.
2. **HorseGPT APP:** after `20261216190000_horsegpt_legal_requests.sql`, run the migration in the four pieces
   marked `-- PIECE n OF 4`. Paste each piece from its marker to the line before the next marker. The header
   above piece 1 is comments only.

   | Piece | Size | Contents | Ends with |
   |---|---|---|---|
   | 1 (with header) | ~18.6 KB | `member_label`, `listings` + guard, saves, alerts, `listings` bucket + storage policies | RLS on (enable + force), anon revoked, column grants |
   | 2 | ~23 KB | inquiries, reviews, featured-ad orders, `featured_ad_prices` setting, lockbox `listing_views`, `market_search`, `market_listing`, `listing_contact`, `my_listing_inquiries`, `feature_listing_start`, `svc_feature_order_paid` | RLS on, anon revoked |
   | 3 | ~25 KB | auctions, lots, lockbox reserves/leaders/bidder numbers, bids, `place_bid`, `auction_lots_view`, `market_tick`, pg_cron `horsegpt-market-tick` (every minute; skipped if pg_cron is missing) | RLS on, anon revoked |
   | 4 | ~10 KB | breedings: `recipient_name`, `recipient_animal_id`, `contract_id`, `fee_cents`, `fee_paid_cents` + guard; `stallion_directory`, `stallion_booking_request`, `breeding_board` | anon revoked, column grants |

   Pieces 1 and 4 are under 20 KB. They are kept as they are so that each piece is a whole feature. The pieces
   must run in order (piece 2 calls helpers from piece 1, and so on). `market_listing` (piece 2) reads auction
   tables from piece 3 only when it runs, so it is safe to create first.

## Undo

- App: run `web/supabase/undo/UNDO_20261217050000_horsegpt_wave4_market.sql`. Empty the `listings` bucket from the
  dashboard first (the bucket row is deleted only if it is empty). Sales leads and booked breedings made through
  the new functions stay as ordinary rows.
- yalls-backend: run `web/supabase/wave4/UNDO_registry_wave4_reads.sql`.
- Both were tested locally: undo, then apply again, then the tests pass.

## Test results (local Postgres 16 with `supabase/test/auth_stub.sql`, all migrations applied in order)

`APPLY_MIGRATIONS=1 node scripts/rls-test.mjs` applies everything, including this migration, without errors.

| Suite | Result |
|---|---|
| scripts/rls-test.mjs | 26 passed, 0 failed |
| rls_barn_care | 38 / 0 |
| rls_billing_admin | 40 / 0 |
| rls_chat_support | 42 / 0 |
| rls_horses_results | 36 / 0 |
| rls_profiles_social | 30 / 0 |
| rls_research_memory | 22 / 0 |
| rls_uploads | 32 / 0 |
| **rls_wave4** | **15 / 0** |
| **Total** | **281 passed, 0 failed** |

Applying piece by piece (pieces 1 to 4 run one after another with `ON_ERROR_STOP`) also works, and rls_wave4
passes afterwards.

rls_wave4 covers these cases:
- Signed-out visitors can't read any table, lockbox table, function or the bucket.
- Members see active ads that haven't expired. Sellers see their own drafts.
- Search and ad pages show "Member N" or the farm page name, never a name or email.
- Views are counted once per member per day.
- The `lease_share` filter works.
- Sellers can edit only their own ads. `featured_until`, `views`, `seller_id` and `expires_at` are blocked
  by both the grants and the trigger.
- Photos must be in the seller's own folder. A live ad needs a photo.
- In storage, members write only to their own folder and read photos of live ads only.
- Featured ads come only from an order paid through the service role.
- Inquiries are seen by the buyer and seller only. Contacting a seller opens a DM and creates a sales lead
  labeled "Member N", with no email or phone. A buyer can only close an inquiry.
- A review needs an inquiry on that seller's ad. One review per ad. The seller can reply once.
- Bids must be at least the opening bid or the current bid plus the increment. The host and seller can't bid.
  Bids can't be inserted directly. Bidders see their own bids. The host sees bidder numbers only, never
  bidder_id or the maximum.
- Proxy bidding: the leader's maximum answers new bids. A higher maximum takes the lead one increment above it.
  Raising your own maximum doesn't raise the price. Outbid notices are sent.
- The reserve stays hidden; members only see whether it is met. When the leader's maximum reaches the reserve,
  the price jumps to the reserve. The reserve can't change after the first bid.
- Anti-snipe: a bid in the last 2 minutes moves the end to now + 2 minutes. Closed lots and draft sales
  refuse bids.
- Limit of 60 bids an hour.
- The closing job marks lots sold or passed. The winner's notice says HorseGPT doesn't take payment.
- `stallion_directory` lists only stallions taking bookings, with no booking contact or owner data.
- Booking requests: the owner can't book their own stallion, bad methods are refused, and the request is seen
  by the requester and the stallion owner only.
- Breedings: the recipient, contract and fee columns work. The recipient mare must be a horse you can see.
  `breeding_board` shows the due countdown (last bred date + 340 days).

Two fixes came out of testing:
1. `listings` and `auctions` SELECT policies check the seller or host on the row itself. Without this,
   `insert ... returning` fails, because the definer helper can't see the new row yet.
2. `featured_ad_prices` is stored with `is_public = false`. The billing suite checks the exact list of public
   settings. Prices reach the app through the order row (`listing_feature_orders.amount_cents`).

## Live read-only checks on yalls-backend (section A)

Every function body was run as a plain SELECT against the live tables. Nothing was created there.

| Function | Example | Rows | Time |
|---|---|---|---|
| horsegpt_stallions | q = SLICK | 29 (Slick By Design: 28 programs, 2015–2027, discipline both) | 521 ms |
| horsegpt_stallions | program royal_crown, year 2025 | 115 | 849 ms |
| horsegpt_stallion_in_foal | UNION RAGS | 94 mares | 132 ms |
| horsegpt_incentive_programs | all | royal_crown: 642 stallions, 314 foals, $4,981,401 paid (deduplicated) | 12.8 s as a live query → now read from MV `w4_program_stats` |
| horsegpt_incentive_fees | future_fortunes | 32 | 18 ms |
| horsegpt_incentive_eligibility | slick and classy / SLICK BY DESIGN / 2024 | BRN4D eligible (4 payouts, $245.96); others sire_enrolled | 4.9 s as a live query → now uses MVs `w4_enrollments`, `w4_foals`, `w4_payouts` with indexes |
| horsegpt_sale_results | sire FAVORITE CARTEL, Heritage Place, 2025 | 119 | 285 ms |
| horsegpt_sale_catalogs | all | — | 4.1 s as a live query → now read from MV `w4_sale_catalogs` |
| horsegpt_sale_price_stats | FAVORITE CARTEL | 2026: 79 sold, 20 RNA, median $30,000 | ~200 ms |
| horsegpt_name_check | ACRES OF DOCSANNA / DASH TA FAME | 1 exact / 25 close | 422 / 358 ms |

Three functions were too slow as live queries, so they now read materialized views. Their timings after the
switch could not be measured on live, because that would mean creating the views there. Reads from an indexed
materialized view of that size are normally well under 1.5 s. Please time them once after applying.

Source sizes: enrollments 43,110; foals 191,942; payouts 410,542; sales 146,435; fees 1,932; allbreed identity 48,849.

Data notes:
- `incentive_payouts_clean` still has exact duplicate rows. For example, royal_crown has 71,616 rows but 70,204
  distinct ones, and cowboy_state_stallions shows $734,202 raw against $582,932 deduplicated. `w4_payouts`
  uses DISTINCT.
- Program discipline is `barrel`, `roping` or `both` (the program appears in both data sets).
- Sale rows never include the consignor, buyer or buyer state. Fee text has emails and phone numbers masked.
- No indexes exist on the barrel_db sale tables. Section 8 has optional ones.
