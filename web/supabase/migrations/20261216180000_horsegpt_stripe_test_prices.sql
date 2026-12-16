-- HorseGPT: put the Stripe TEST price ids on the six plans, and the Business seat price Kinnon settled
-- (2026-12-16 01:40Z, "we already have went over all the pricing plans"; source: sheet
-- "HorseGPT day-one tiers and features", tab "HorseGPT tiers": Business $25 a seat; yearly = 10 x monthly).
-- Needs 20261216150000_horsegpt_billing_admin.sql first. Stripe account acct_1Sajiq2MeX640A0i, test mode.
-- Price ids are not secrets (they are also in Vercel as STRIPE_PRICE_*).
--
-- UNDO:
--   update horsegpt.plans set stripe_price_id_month = null, stripe_price_id_year = null;
--   update horsegpt.plans set price_cents = null, yearly_price_cents = null, price_note = 'Per seat, price to be set'
--    where slug = 'business';

update horsegpt.plans set stripe_price_id_month = 'price_1Un77v2MeX640A0iOwTs2CUA', stripe_price_id_year = 'price_1Un7872MeX640A0iunLX2rw4'
 where slug = 'starter';
update horsegpt.plans set stripe_price_id_month = 'price_1Un77v2MeX640A0igsjP4Fai', stripe_price_id_year = 'price_1Un7882MeX640A0iZAULrPTP'
 where slug = 'plus';
update horsegpt.plans set stripe_price_id_month = 'price_1Un77w2MeX640A0iIx2Si0rv', stripe_price_id_year = 'price_1Un7892MeX640A0iS2p2sZC2'
 where slug = 'pro';
update horsegpt.plans set stripe_price_id_month = 'price_1Un77x2MeX640A0iTFUtbbXz', stripe_price_id_year = 'price_1Un78A2MeX640A0iSvuAvNga'
 where slug = 'max';
update horsegpt.plans set price_cents = 2500, yearly_price_cents = 25000, price_note = 'Per seat',
       stripe_price_id_month = 'price_1Un77y2MeX640A0i5J7RC5Dd', stripe_price_id_year = 'price_1Un78A2MeX640A0i0bOFdAQI'
 where slug = 'business';
-- Free has no Stripe price in the app (it is never sold); the $0 Stripe price price_1Un77j2MeX640A0i4s7C0ZHk is unused.
