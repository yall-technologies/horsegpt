# Wave 4 contract: breeding, stallions, marketplace, sales and auctions

Owner: build job D (thread "Build breeding, marketplace and sales screens"), branch `claude/project-thread-oe0ty8`
off `wave1-web-app`. Screens, data layer, migrations and tests are written against the names below. The backend
thread applies the SQL live; until then screens show their empty state ("isn't switched on yet"), never an error.

Rules for everything in this wave
- No personal names, emails, phones or addresses on any screen from scraped data. From barrel_db / roping_db we
  never return owner, nominator, buyer, consignor, rider, email, phone or address columns. Farm/company pages
  members made themselves (horsegpt.profiles) are fine. Horse names, sires, dams, sale names, prices are fine.
- Every figure from outside data shows its source (source_url link or source label) like the Sires page does.
- No money moves in HorseGPT for horse sales or auction bids. Bids are offers; payment happens between buyer and
  seller. Paid featured ads use the existing Stripe test checkout (billing thread owns prices).
- Quiet Barn: reuse components/ui/* (PageHeader, EmptyState, ErrorState, Card, Chip, Badge, Tabs, Skeleton,
  buttonClass, Icon) and components/care/fields (Field, TextInput ...). Phone 390 px and laptop 1440 px. Each screen
  has empty, loading (loading.tsx), error and filled states. Links in text are underlined (axe link-in-text-block).

## A. yalls-backend (results/registry DB): read functions, key-gated, anon only

Same pattern as supabase/registry/20261215_horsegpt_read_lookup.sql (`horsegpt_read.ok(p_key)`, security definer,
`set search_path = ''`, raise 42501 when the key is wrong). App calls them with `registryRows()` from
lib/registry-read.ts. SQL file: supabase/wave4/registry_wave4_reads.sql (+ UNDO file). Text inputs are trimmed and
capped; LIKE wildcards stripped; every function has a hard row limit.

| Function | Args (after p_key) | Returns (setof) |
|---|---|---|
| `horsegpt_stallions` | p_q text, p_program text, p_year int, p_limit int (<=50), p_offset int | stallion text, programs text[], years text ("2019-2026"), latest_year int, program_count int, discipline text ('barrel','roping','both'), total_count bigint |
| `horsegpt_stallion_programs` | p_stallion text | program text, year text, status text, discipline text, source_url text (max 300) |
| `horsegpt_stallion_in_foal` | p_stallion text | mare text, sale_name text, sale_date text, hip text, last_service_date text, source_url text (mares sold in foal to him, max 100) |
| `horsegpt_incentive_programs` | (none) | program_slug text, program text, discipline text, stallion_count int, foal_count int, payout_total numeric, first_year text, last_year text, website text |
| `horsegpt_incentive_fees` | p_program text | year text, item text, amount text, due_date text, detail text, source_url text (max 300) |
| `horsegpt_incentive_eligibility` | p_horse text, p_sire text, p_foal_year int | program text, discipline text, sire_enrolled bool, sire_years text[], foal_nominated bool, nomination_year text, payouts_count int, payouts_total numeric, verdict text ('eligible','sire_enrolled','not_enrolled'), note text, source_url text |
| `horsegpt_sale_results` | p_q text (horse), p_sire text, p_sale text, p_year int, p_platform text, p_sort text ('date','price'), p_limit int (<=50), p_offset int | id text, hip text, horse text, sire text, dam text, sex text, foal_date text, price numeric, currency text, sale_name text, sale_date text, sale_location text, result_status text, in_foal_to text, source_platform text, source_url text, total_count bigint |
| `horsegpt_sale_catalogs` | p_q text, p_year int, p_limit int (<=50) | sale_name text, sale_date text, sale_location text, source_platform text, lots int, sold int, rno int, median_price numeric, top_price numeric, currency text |
| `horsegpt_sale_price_stats` | p_sire text | year int, sold int, rno int, median_price numeric, avg_price numeric, top_price numeric, currency text |
| `horsegpt_name_check` | p_name text | name text, horse_id text, breed text, foaled text, exact bool (max 25: exact matches first, then close spellings) |

Sale data = union of barrel_db.sale_results, sale_results_fasigtipton, sale_results_keeneland (consignor, buyer,
buyer_state never returned). Incentives = barrel_db.stallion_incentive_enrollment + incentive_stallion_enrollments
(+ roping_db.stallion_enrollments), incentive_foals (+ roping_db.nominated_foals), incentive_payouts_clean
(+ roping_db.incentive_payouts), incentive_rules_fees. Eligibility rule shown to members: "sire enrolled for the
breeding year (foal year minus 1) or the foal year, and foal nominated; always check the program's own rules".

## B. HorseGPT APP (lbzgwhyuvgtrixmhymtu): new tables and functions, schema horsegpt

Migration: web/supabase/migrations/20261217050000_horsegpt_wave4_market.sql (+ supabase/undo/UNDO_...).
RLS forced on every table, anon revoked, tests in supabase/test/rls_wave4.mjs.

Tables
- `listings`: id uuid, seller_id uuid default auth.uid(), profile_id uuid null (seller's farm/business page),
  kind text ('horse_sale','horse_lease','horse_share','rehome','stallion_service','tack','trailer','property','equipment'),
  status text ('draft','active','pending','sold','withdrawn','expired') default 'draft', title text (3-120),
  description text (<=5000), price_cents bigint null, price_mode text ('fixed','obo','call','free','auction','adoption_fee'),
  animal_id uuid null, registry_horse_id text null, breed text, sex text, color text, foal_year int, height_hands numeric(3,1),
  disciplines text[], sire text, dam text, city text, state text (2), details jsonb (trailer/property/tack specifics),
  photos jsonb [{path, alt}], video_url text (https), share_records bool default false (buyers can see the horse's
  health/vet/X-ray records via share), featured_until timestamptz (set only by the billing webhook/admin),
  views int default 0, expires_at timestamptz default now()+60 days, created_at, updated_at.
  Select: active listings to any member; seller (and profile admins) all their own. Insert/update/delete: seller.
  Guard trigger: seller cannot set featured_until/views; status 'active' needs title + kind + (photo or kind in tack/property).
- `listing_saves` (user_id, listing_id, created_at) PK both. Own rows only.
- `listing_alerts` (id, owner_id, label, filters jsonb, created_at, last_matched_at). Own rows only. (Buyer matching.)
- `listing_inquiries` (id, listing_id, buyer_id default auth.uid(), kind ('question','trial','offer','visit'),
  body text 1-2000, offer_cents, status ('open','answered','accepted','declined','closed'), dm_thread_id uuid, created_at).
  Buyer sees own; seller sees inquiries on own listings.
- `seller_reviews` (id, seller_id, reviewer_id default auth.uid(), listing_id, rating 1-5, body <=1000, created_at),
  unique (reviewer_id, listing_id); insert only if reviewer has an inquiry on that listing and is not the seller.
  Readable by all members. Seller may add one `reply` text.
- `auctions` (id, host_id default auth.uid(), profile_id, title, description, starts_at, ends_at, status
  ('draft','live','closed','cancelled'), terms text, buyer_premium_pct numeric(4,2) default 0, created_at).
- `auction_lots` (id, auction_id, listing_id, lot_no int, opening_cents, increment_cents default 10000, ends_at,
  current_cents, bid_count int, status ('open','sold','passed','withdrawn')). Reserve lives in
  `horsegpt_lockbox.auction_reserves (lot_id, reserve_cents)`; members only see `reserve_met bool` via the function.
- `auction_bids` (id, lot_id, bidder_id default auth.uid(), amount_cents, max_cents (proxy, private), created_at).
  Bidder sees own bids only; host sees all bids on own lots (bidder shown as "Bidder 3", never a name).
- `listing_feature_orders` (id, listing_id, buyer_id, days int, amount_cents, status ('pending','paid','cancelled'),
  stripe_session_id, created_at). Paid by the Stripe webhook (service role) which sets listings.featured_until.

Breeding additions (existing tables kept): `breedings` gets `recipient_name text`, `recipient_animal_id uuid`
(embryo transfer recipients), `contract_id uuid` (horsegpt.client_contracts), `fee_cents bigint`, `fee_paid_cents bigint`.
Semen collections/shipments/orders, heat cycles, ultrasounds, pregnancy checks, foal checks use the existing
`care_record_add(p_animal, p_area 'breeding', p_kind, ...)` kinds.

Functions (rpc, schema horsegpt, security invoker unless noted)
- `market_search(p_kind text, p_q text, p_breed text, p_sex text, p_discipline text, p_state text, p_min_cents bigint,
  p_max_cents bigint, p_min_age int, p_max_age int, p_sort text ('new','price_low','price_high','featured'), p_limit int,
  p_offset int)` -> listing cards: id, kind, title, price_cents, price_mode, breed, sex, color, foal_year, city, state,
  photo_path, featured bool, saved bool, seller_label text (farm page name or "Member 1024"), created_at, total_count.
- `market_listing(p_id uuid)` -> one listing with seller_label, seller_profile_slug, seller_rating numeric,
  seller_reviews int, is_mine bool, saved bool, auction lot info (lot_id, current_cents, ends_at, reserve_met) when listed
  in a live auction. Increments views (once per viewer per day).
- `listing_contact(p_listing uuid, p_kind text, p_body text, p_offer_cents bigint)` (security definer) -> inquiry id;
  opens/uses a DM thread with the seller (dm_open + dm_send), adds a `sales_leads` row for the seller (buyer shown by
  member label), refuses own listing and blocked members.
- `my_listing_inquiries()` -> inquiries on my listings with buyer_label and listing title (seller's leads view).
- `stallion_directory(p_q text, p_method text, p_state text, p_limit int)` (security definer) -> members' own
  stallions standing at stud: animal_id, name, breed, color, foal_year, fee_cents, fee_year, methods text[],
  incentives text[], station_name, state, standing_profile_slug, registry_ref. Only `accepting_bookings`.
- `stallion_booking_request(p_stallion uuid, p_mare_animal uuid, p_mare_name text, p_mare_registry_id text,
  p_method text, p_season_year int, p_note text)` -> breedings.id (status 'booked'); tells the stallion side.
- `breeding_board(p_season_year int)` -> my breedings (mare side and stallion side) with due_on, days_to_due,
  status, last check, next check due, foal info.
- `place_bid(p_lot uuid, p_amount_cents bigint, p_max_cents bigint)` (security definer) -> { current_cents,
  you_lead bool, ends_at, reserve_met bool, bid_count }. Rules: lot open and before ends_at; amount >= current +
  increment (or opening when no bids); not the seller/host; a bid in the last 2 minutes pushes ends_at to now()+2 min;
  proxy (max) bids raise automatically up to max. Max 60 bids per member per hour.
- `auction_lots_view(p_auction uuid)` -> lots with listing title/photo, current_cents, bid_count, ends_at, status,
  reserve_met, you_lead, your_max_cents.
- `feature_listing_start(p_listing uuid, p_days int (7|30))` -> order id; the app then calls the existing
  stripe-checkout edge function with kind 'featured_ad'.

## C. App routes (owner sub-area in brackets)

- [breeding] /breeding (board: this season's mares, due-date countdown, next checks), /breeding/new (track a
  breeding: mare, stallion from directory or registry or typed, method, dates), /breeding/[id] (timeline: heat,
  breeding, ultrasound/pregnancy checks, foaling, foal milestones, registration, contract and fee paid),
  /breeding/stallion/[animalId] (my stallion: bookings, collections, shipments, semen orders, fee, standing info),
  /breeding/plan (hypothetical mating: two pedigrees side by side, common ancestors, inbreeding % (Wright),
  nick note from shared lines), /breeding/color (foal color and genetics calculator).
- [stallions] /stallions (directory: members' stallions standing + every stallion enrolled in incentives, filters
  program / year / method / state), /stallions/[name] (programs by year, fee, in-foal mares sold, offspring sale stats,
  link to /sires/[key] and "Request a breeding"), /incentives (programs list), /incentives/[program] (fees and
  deadlines, enrolled stallions), /incentives/check (is my horse eligible: horse + sire + foal year -> per program
  verdict).
- [market] /market (browse with filters, tabs: Horses, Lease and share, Rehome, Stallion service, Tack, Trailers,
  Property), /market/[id] (listing: photos, facts, pedigree link, shared records, seller card with reviews, Contact /
  Request a trial / Make an offer, Save), /market/new and /market/[id]/edit (post an ad; can start from one of my
  horses, AI "write my ad" button uses the chat model), /market/mine (my ads + inquiries/leads + feature an ad),
  /market/saved (saved ads + saved searches/alerts), /market/sellers/[id] reviews.
- [sales] /sales (sale results search: horse, sire, sale, year, platform; price history), /sales/catalogs
  (sales list) and /sales/catalogs/[sale] (lots with my private notes and ratings = sale_notes), /sales/price
  (price and prospect scoring: pick a horse -> comparable sales, sire sale stats, prospect score with reasons),
  /sales/name-check (registry name check), /auctions (live and upcoming), /auctions/[id] (lots, bid, proxy max,
  countdown), /auctions/new (host an online sale from my listings).

## D. Flows (each gets one Playwright spec in tests/e2e/wave4-*.spec.ts, phone + laptop, axe check)
track a breeding / pregnancy; find or pick a stallion; nominate / check incentive eligibility; browse and filter
horses for sale; post an ad / sell a horse; contact a seller / request a trial; bid in an online auction; research a
sale horse (sale results + price); registry name check.
