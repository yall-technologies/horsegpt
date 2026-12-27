// Row-level security tests for wave 4: market ads, inquiries, reviews, featured ads, online auctions,
// stallion directory, booking requests and breeding additions (migration 20261217050000_horsegpt_wave4_market.sql).
// Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave4_2.mjs
// Part 2 of 2.
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, rows, count, member, ad, lot, bid, stallion } from "./harness/wave4-helpers.mjs";

await check("anti-snipe: a bid in the last 2 minutes pushes the end to 2 minutes out; closed lots refuse bids", async () => {
  const host = await member();
  const a = await member();
  const w = await lot(host, { endsIn: "30 seconds" });
  const r = await bid(a, w.lot, 100000);
  await asOwner();
  const t = await one(`select (now() + interval '2 minutes') e, $1::timestamptz got`, [r.ends_at]);
  assert(Math.abs(new Date(t.got) - new Date(t.e)) < 1000, "end pushed to now + 2 minutes");
  const late = await lot(host, { endsIn: "-1 minute" });
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.place_bid($1, 100000)`, [late.lot], /HG_LOT_CLOSED/);
  await as("authenticated", host);
  const d = (await one(`insert into horsegpt.auctions (title, starts_at, ends_at, status)
    values ('Draft sale', now() - interval '1 hour', now() + interval '1 day', 'draft') returning id`)).id;
  const li = await ad(host, { title: "Draft lot" });
  await as("authenticated", host);
  const dl = (await one(`insert into horsegpt.auction_lots (auction_id, listing_id, lot_no, opening_cents, ends_at)
    values ($1, $2, 1, 100, now() + interval '1 hour') returning id`, [d, li])).id;
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.place_bid($1, 100)`, [dl], /HG_NOT_FOUND|HG_AUCTION_NOT_OPEN/);
});
await check("bid limit: 60 bids an hour per member", async () => {
  const host = await member();
  const a = await member();
  const w = await lot(host);
  await asOwner();
  await db.query(`insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents)
    select $1, $2, 9, 1 from generate_series(1, 60)`, [w.lot, a]);
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.place_bid($1, 100000)`, [w.lot], /HG_RATE_LIMIT/);
});
await check("closing job: ended lots close as sold (reserve met) or passed and the winner is told", async () => {
  const host = await member();
  const a = await member();
  const w1 = await lot(host);
  await bid(a, w1.lot, 100000);
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_auction_system', 'on', true)`);
  await db.query(`update horsegpt.auction_lots set ends_at = now() - interval '1 second' where id = $1`, [w1.lot]);
  await db.query(`select set_config('horsegpt.allow_auction_system', 'off', true)`);
  await db.query(`select horsegpt.market_tick()`);
  assert((await one(`select status from horsegpt.auction_lots where id = $1`, [w1.lot])).status === "sold", "lot sold");
  const note = await one(`select body, link from horsegpt.notifications where user_id = $1 and kind like 'auction_won%'`, [a]);
  const deal = await one(`select id, status, amount_cents from horsegpt.tradingpost_orders where lot_id = $1 and buyer_id = $2`, [w1.lot, a]);
  assert(deal?.status === "open", "the winner and the seller get a deal to finish it in");
  assert(note && /Open your deal/.test(note.body || "") && note.link === `/market/deals/${deal.id}`, "winner sent to the deal");
});
await check("stallion directory lists only stallions taking bookings, without contact or owner data", async () => {
  const owner = await member();
  const viewer = await member();
  const yes = await stallion(owner, true);
  const no = await stallion(owner, false);
  await as("authenticated", viewer);
  const d = await rows(`select * from horsegpt.stallion_directory()`);
  const ids = d.map((x) => x.animal_id);
  assert(ids.includes(yes) && !ids.includes(no), "only accepting stallions");
  const txt = JSON.stringify(d);
  assert(!/555-0100|jane|example\.test|Rider/i.test(txt) && !("owner_id" in d[0]) && !("booking_contact" in d[0]), "no personal data");
  assert((await rows(`select * from horsegpt.stallion_directory(p_method => 'live_cover')`)).length === 0, "method filter");
});
await check("booking request: makes a booked breeding both sides see; own stallion and bad method refused", async () => {
  const owner = await member();
  const mareOwner = await member();
  const third = await member();
  const stud = await stallion(owner);
  const closed = await stallion(owner, false);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.stallion_booking_request($1, null, 'My mare')`, [stud], /HG_OWN_STALLION/);
  await as("authenticated", mareOwner);
  await mustFail(`select horsegpt.stallion_booking_request($1, null, 'Doc mare')`, [closed], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.stallion_booking_request($1, null, '  ')`, [stud], /HG_BAD_MARE/);
  await mustFail(`select horsegpt.stallion_booking_request($1, null, 'Doc mare', null, 'live_cover')`, [stud], /HG_BAD_METHOD/);
  const b = (await one(`select horsegpt.stallion_booking_request($1, null, 'Doc mare', null, 'frozen') b`, [stud])).b;
  assert((await count(`select count(*) n from horsegpt.breedings where id = $1`, [b])) === 1, "requester sees it");
  await as("authenticated", owner);
  const row = await one(`select status, mare_name from horsegpt.breedings where id = $1`, [b]);
  assert(row && row.status === "booked" && row.mare_name === "Doc mare", "stallion owner sees the booking");
  await as("authenticated", third);
  assert((await count(`select count(*) n from horsegpt.breedings where id = $1`, [b])) === 0, "third member sees nothing");
});
await check("breedings: recipient mare, contract and fee columns; recipient must be a horse you can see; board shows them", async () => {
  const owner = await member();
  const other = await member();
  await as("authenticated", other);
  const secret = (await one(`insert into horsegpt.animals (name, visibility) values ('Hidden recip', 'private') returning id`)).id;
  await as("authenticated", owner);
  const mare = (await one(`insert into horsegpt.animals (name, sex) values ('Donor mare', 'mare') returning id`)).id;
  const recip = (await one(`insert into horsegpt.animals (name, sex) values ('Recip 12', 'mare') returning id`)).id;
  await mustFail(`insert into horsegpt.breedings (season_year, mare_animal_id, recipient_animal_id) values (extract(year from now())::int, $1, $2)`,
    [mare, secret], /HG_NOT_FOUND/);
  const b = (await one(`insert into horsegpt.breedings (season_year, mare_animal_id, stallion_name, method, bred_dates,
      recipient_name, recipient_animal_id, fee_cents, fee_paid_cents)
    values (extract(year from now())::int, $1, 'FAMOUS STUD', 'embryo_transfer', array[current_date - 10],
      'Recip 12', $2, 250000, 100000) returning id`, [mare, recip])).id;
  await db.query(`update horsegpt.breedings set fee_paid_cents = 250000 where id = $1`, [b]);
  await mustFail(`update horsegpt.breedings set recipient_animal_id = $2 where id = $1`, [b, secret], /HG_NOT_FOUND/);
  const fakeContract = randomUUID();
  await mustFail(`update horsegpt.breedings set contract_id = $2 where id = $1`, [b, fakeContract], /HG_NOT_FOUND|foreign key/);
  const board = await rows(`select * from horsegpt.breeding_board()`);
  const r = board.find((x) => x.id === b);
  assert(r && r.side === "mare" && r.recipient_name === "Recip 12" && Number(r.fee_paid_cents) === 250000, "board row");
  assert(r.days_to_due === 330, `due countdown ${r.days_to_due}`);
  await as("authenticated", other);
  assert((await rows(`select * from horsegpt.breeding_board()`)).every((x) => x.id !== b), "other member sees no board row");
});

await finish();
