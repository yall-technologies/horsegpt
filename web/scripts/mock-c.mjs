// Dev-only sample data for the group c screens (event visit and map, event video, timing files, auctions), served by
// scripts/mock-supabase.mjs. Never used in production or CI. Sample names only (no real people or places).
//   GET /__c?mode=empty|fail|normal switches the sample set.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { query } from "./mock-care.mjs";
import { checkBid, outcome } from "../lib/auction.ts";

const OTHER = "00000000-0000-4000-8000-000000000002";
const THIRD = "00000000-0000-4000-8000-000000000003";
export const C_EVENT = "44444444-4444-4444-8444-444444444444"; // the member's own event (also in the base sample list)
export const C_OTHER_EVENT = "55555555-5555-4555-8555-555555555555";
export const C_LOT_OPEN = "66666666-6666-4666-8666-000000000001";
export const C_LOT_WON = "66666666-6666-4666-8666-000000000002";
export const C_LOT_MINE = "66666666-6666-4666-8666-000000000003";
const CLASS_4D = "77777777-7777-4777-8777-000000000001";

const MEDIA = new URL("./mock-c-media/", import.meta.url);
const img = (n) => readFileSync(new URL(n, MEDIA));

let me = "";
let mode = "normal";
let t = {};

const iso = (msFromNow) => new Date(Date.now() + msFromNow).toISOString();
const H = 3_600_000, D = 24 * H;
const day = (n) => new Date(Date.now() + n * D).toISOString().slice(0, 10);

function seed(baseTables) {
  const ev = baseTables.events.find((e) => e.id === C_EVENT);
  if (ev) Object.assign(ev, { owner_id: me, slug: "sample-winter-series", kind: "jackpot", venue: "Sample Arena", city: "Sample Town", state: "TX",
    about: "Open 4D barrels both days, youth and senior sidepots. Spectators welcome.", venue_map_path: `${me}/maps/${C_EVENT}/map.png`, timezone: "America/Chicago",
    contact: "office@example.test", status: "published" });
  if (!baseTables.events.some((e) => e.id === C_OTHER_EVENT)) {
    baseTables.events.push({ id: C_OTHER_EVENT, owner_id: OTHER, name: "Sample County Fair horse show", slug: "sample-county-fair", kind: "show", starts_on: day(0), ends_on: day(2),
      venue: "Sample Fairgrounds", city: "Sample City", state: "OK", status: "published", entries_close_at: null, about: "Halter, western pleasure and ranch riding over three days.",
      venue_map_path: `${OTHER}/maps/${C_OTHER_EVENT}/map.png`, timezone: "America/Chicago", contact: null });
  }
  if (mode === "empty") {
    t = { event_ticket_types: [], event_visit_info: [], venue_map_pins: [], event_saves: [], event_streams: [], classes: [], event_schedule: [],
      result_uploads: [], result_upload_rows: [], event_auction_lots: [], event_auction_bids: [], producer_applications: [] };
    if (ev) ev.venue_map_path = null;
    return;
  }
  const at = (d, hm) => new Date(`${day(d)}T${hm}:00-06:00`).toISOString();
  t = {
    producer_applications: [{ id: randomUUID(), user_id: me, org_name: "Sample Productions", status: "approved", created_at: iso(-30 * D) }],
    classes: [
      { id: CLASS_4D, event_id: C_EVENT, name: "Open 4D", status: "open", sort: 1, created_at: iso(-D) },
      { id: randomUUID(), event_id: C_EVENT, name: "Youth 3D", status: "open", sort: 2, created_at: iso(-D) },
    ],
    event_ticket_types: [
      { id: randomUUID(), event_id: C_EVENT, name: "Adult day pass", price_cents: 1500, sale: "link", buy_url: "https://tickets.example.test/sample-winter-series", note: "Good for both arenas", sort: 1, created_at: iso(-D) },
      { id: randomUUID(), event_id: C_EVENT, name: "Weekend pass", price_cents: 2500, sale: "stripe", buy_url: null, note: null, sort: 2, created_at: iso(-D) },
      { id: randomUUID(), event_id: C_EVENT, name: "Kids under 6", price_cents: null, sale: "free", buy_url: null, note: "With a paying adult", sort: 3, created_at: iso(-D) },
      { id: randomUUID(), event_id: C_OTHER_EVENT, name: "Grounds pass", price_cents: 1000, sale: "gate", buy_url: null, note: "Cash or card at the gate", sort: 1, created_at: iso(-D) },
    ],
    event_visit_info: [
      { event_id: C_EVENT, parking: "Free parking in the north lot. Trailers and RVs use the east gate.", food: "Concession stand by the main arena, 7 AM to 8 PM. Coolers are fine.",
        gates: "Gates open at 7 AM both days.", getting_there: "Turn in at the second entrance off the county road and follow the signs.", accessibility: "Accessible parking next to the show office. Bleachers have a ramp at the south end." },
      { event_id: C_OTHER_EVENT, parking: "Park in the fairground lot off the main road.", food: "Food trucks by the livestock barn.", gates: null, getting_there: null, accessibility: null },
    ],
    venue_map_pins: [
      ["ring", "Main arena", 9, 13], ["warmup", "Warm-up pen", 59, 13], ["stalls", "Barn A", 9, 61], ["stalls", "Barn B", 32, 61], ["parking", "North lot", 59, 61],
      ["food", "Concession", 87, 12], ["restrooms", "Restrooms", 87, 30], ["office", "Show office", 75, 47], ["first_aid", "First aid", 52, 47],
    ].map(([kind, label, x, y], i) => ({ id: randomUUID(), event_id: C_EVENT, kind, label, x, y, created_at: iso(-D + i * 1000) }))
      .concat([{ id: randomUUID(), event_id: C_OTHER_EVENT, kind: "ring", label: "Show ring", x: 30, y: 30, created_at: iso(-D) }]),
    event_saves: [{ event_id: C_OTHER_EVENT, user_id: me, created_at: iso(-H) }],
    event_schedule: [
      { id: randomUUID(), event_id: C_EVENT, starts_at: at(9, "08:00"), label: "Open 4D, first go", arena: "Main arena" },
      { id: randomUUID(), event_id: C_EVENT, starts_at: at(9, "13:00"), label: "Youth 3D", arena: "Main arena" },
      { id: randomUUID(), event_id: C_EVENT, starts_at: at(10, "09:00"), label: "Open 4D, second go", arena: "Main arena" },
    ],
    event_streams: [
      { id: randomUUID(), event_id: C_OTHER_EVENT, class_id: null, day: day(0), title: "Show ring live", kind: "live", url: "https://www.youtube.com/watch?v=abcDEF12345", starts_at: iso(-H), ends_at: iso(5 * H), is_live: true, created_at: iso(-D) },
      { id: randomUUID(), event_id: C_EVENT, class_id: CLASS_4D, day: day(9), title: "Main arena", kind: "live", url: "https://stream.example.test/sample-arena", starts_at: at(9, "08:00"), ends_at: at(9, "18:00"), is_live: false, created_at: iso(-D) },
      { id: randomUUID(), event_id: C_EVENT, class_id: null, day: day(-5), title: "Last month's short go replay", kind: "replay", url: "https://vimeo.com/123456789", starts_at: null, ends_at: null, is_live: false, created_at: iso(-D) },
      { id: randomUUID(), event_id: C_OTHER_EVENT, class_id: null, day: day(1), title: "Ranch riding, day 2", kind: "live", url: "https://stream.example.test/county-fair-day-2", starts_at: iso(20 * H), ends_at: iso(26 * H), is_live: false, created_at: iso(-D) },
    ],
    result_uploads: [],
    result_upload_rows: [],
    event_auction_lots: [
      lot(C_LOT_OPEN, OTHER, { title: "2019 sorrel gelding, barrel prospect", kind: "horse", location: "Sample Town, TX", description: "Started on the pattern, sound, loads and clips. Vet records available.",
        photo_paths: [`${OTHER}/lots/a.jpg`, `${OTHER}/lots/b.jpg`], starting_cents: 250000, increment_cents: 10000, reserve_cents: 400000, high_bid_cents: 380000, high_bidder_id: THIRD, bid_count: 6,
        starts_at: iso(-2 * D), ends_at: iso(26 * H + 12 * 60_000) }),
      lot(randomUUID(), THIRD, { title: "Sample roping saddle, 15 inch", kind: "item", location: "Sample City, OK", photo_paths: [`${THIRD}/lots/c.jpg`], starting_cents: 80000, increment_cents: 2500, reserve_cents: null,
        high_bid_cents: 92500, high_bidder_id: me, bid_count: 4, starts_at: iso(-D), ends_at: iso(3 * H) }),
      lot(randomUUID(), OTHER, { title: "Sample 2-horse slant trailer", kind: "item", location: "Sample Town, TX", photo_paths: [`${OTHER}/lots/d.jpg`], starting_cents: 600000, increment_cents: 25000, reserve_cents: 800000,
        high_bid_cents: null, high_bidder_id: null, bid_count: 0, starts_at: iso(-H), ends_at: iso(5 * D) }),
      lot(C_LOT_WON, OTHER, { title: "Sample bay mare, 2016", kind: "horse", location: "Sample Town, TX", photo_paths: [`${OTHER}/lots/e.jpg`], starting_cents: 300000, increment_cents: 10000, reserve_cents: 350000,
        high_bid_cents: 420000, high_bidder_id: me, bid_count: 9, starts_at: iso(-8 * D), ends_at: iso(-2 * H), status: "closed", result: "sold", winner_id: me, closed_at: iso(-2 * H) }),
      lot(C_LOT_MINE, me, { title: "Sample show halter and lead", kind: "item", location: "Sample Town, TX", photo_paths: [], starting_cents: 5000, increment_cents: 500, reserve_cents: null,
        high_bid_cents: null, high_bidder_id: null, bid_count: 0, starts_at: iso(-H), ends_at: iso(2 * D) }),
    ],
    event_auction_bids: [],
  };
  const bids = [[C_LOT_OPEN, OTHER === me ? THIRD : "00000000-0000-4000-8000-000000000004", 250000], [C_LOT_OPEN, THIRD, 300000], [C_LOT_OPEN, "00000000-0000-4000-8000-000000000004", 340000], [C_LOT_OPEN, THIRD, 380000],
    [C_LOT_WON, THIRD, 400000], [C_LOT_WON, me, 420000]];
  bids.forEach(([lot_id, bidder_id, amount_cents], i) => t.event_auction_bids.push({ id: randomUUID(), lot_id, bidder_id, amount_cents, created_at: iso(-10 * H + i * 60_000) }));
}

function lot(id, seller, o) {
  return { id, seller_id: seller, animal_id: null, event_id: null, soft_close_minutes: 2, extend_minutes: 2, status: "active", result: null, winner_id: null, closed_at: null,
    created_at: iso(-3 * D), original_ends_at: o.ends_at, ...o };
}

/** Seeded group c tables for the real-name mock (mock-port.mjs); baseTables needs events and entries lists. */
export function cTables(baseTables, userId, m = "normal") { mode = m; me = userId; seed(baseTables); return t; }

export function seedC(baseTables, userId) {
  me = userId;
  seed(baseTables);
}

const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "Content-Type": type, "Access-Control-Allow-Origin": "*" });
  res.end(type === "application/json" ? (body === undefined ? "" : JSON.stringify(body)) : body);
};
const rulesOf = (l) => ({ status: l.status, sellerId: l.seller_id, startsAt: l.starts_at, endsAt: l.ends_at, originalEndsAt: l.original_ends_at, startingCents: l.starting_cents,
  incrementCents: l.increment_cents, reserveCents: l.reserve_cents, highBidCents: l.high_bid_cents, highBidderId: l.high_bidder_id, bidCount: l.bid_count,
  softCloseMinutes: l.soft_close_minutes, extendMinutes: l.extend_minutes });

function rpcC(name, body, baseTables) {
  switch (name) {
    case "can_run_event": return baseTables.events.find((e) => e.id === body.p_event)?.owner_id === me;
    case "auction_bid_history": {
      const rows = t.event_auction_bids.filter((b) => b.lot_id === body.p_lot);
      const order = [...new Set([...rows].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((b) => b.bidder_id))];
      return [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((b) => ({ amount_cents: b.amount_cents, created_at: b.created_at, bidder_label: `Bidder ${order.indexOf(b.bidder_id) + 1}`, is_me: b.bidder_id === me }));
    }
    case "auction_place_bid": {
      const l = t.event_auction_lots.find((x) => x.id === body.p_lot);
      if (!l) return { __error: "HG_AUCTION_NOT_OPEN" };
      const c = checkBid(rulesOf(l), me, body.p_amount_cents, new Date());
      if (!c.ok) return { __error: { not_open: "HG_AUCTION_NOT_OPEN", own_lot: "HG_AUCTION_OWN_LOT", already_high: "HG_AUCTION_ALREADY_HIGH", too_high: "HG_AUCTION_TOO_HIGH", bad_amount: "HG_AUCTION_BAD_AMOUNT",
        too_low: `HG_AUCTION_TOO_LOW: ${l.high_bid_cents == null ? l.starting_cents : l.high_bid_cents + l.increment_cents}` }[c.code] };
      t.event_auction_bids.push({ id: randomUUID(), lot_id: l.id, bidder_id: me, amount_cents: body.p_amount_cents, created_at: new Date().toISOString() });
      const extended = c.endsAt !== l.ends_at;
      Object.assign(l, { high_bid_cents: body.p_amount_cents, high_bidder_id: me, bid_count: l.bid_count + 1, ends_at: c.endsAt });
      return [{ high_bid_cents: l.high_bid_cents, ends_at: l.ends_at, extended, bid_count: l.bid_count }];
    }
    case "auction_close": {
      const l = t.event_auction_lots.find((x) => x.id === body.p_lot);
      if (!l || l.status !== "active" || Date.parse(l.ends_at) > Date.now()) return l?.result ?? l?.status ?? null;
      const o = outcome(rulesOf(l), new Date());
      Object.assign(l, { status: "closed", result: o.state, winner_id: o.winnerId, closed_at: new Date().toISOString() });
      return o.state;
    }
    case "auction_contact": {
      const l = t.event_auction_lots.find((x) => x.id === body.p_lot);
      if (!l || l.result !== "sold" || ![l.seller_id, l.winner_id].includes(me)) return [];
      return [{ role: l.seller_id === me ? "winner" : "seller", member_no: 2048, name: "Sample S." }];
    }
    case "timing_upload_publish": {
      const u = t.result_uploads.find((x) => x.id === body.p_upload);
      if (!u || u.status !== "uploaded") return { __error: "HG_BAD_STATUS" };
      const rows = t.result_upload_rows.filter((r) => r.upload_id === u.id);
      if (rows.some((r) => r.issues.length || r.match_status === "needs_review")) return { __error: "HG_ROWS_NEED_REVIEW" };
      for (const r of rows) baseTables.results.push({ id: randomUUID(), event_id: u.event_id, class_id: r.class_id, place: r.place, horse_name: r.horse_name, rider_name: r.rider_name,
        time_text: r.time_text, back_number: r.back_number, status: "official", upload_id: u.id });
      Object.assign(u, { status: "published", published_at: new Date().toISOString() });
      return "published";
    }
    default: return undefined;
  }
}

/** Handles the group c routes; returns true when it answered. */
export function routeC(req, res, url, body, baseTables) {
  if (url.pathname === "/__c") {
    mode = url.searchParams.get("mode") ?? "normal";
    seed(baseTables);
    return send(res, 200, { mode }), true;
  }
  // storage: signed links and file bytes for the private "event-media" bucket
  if (url.pathname.startsWith("/storage/v1/object/sign/event-media")) {
    const rest = url.pathname.slice("/storage/v1/object/sign/event-media".length).replace(/^\//, "");
    if (req.method === "GET") {
      const file = rest.includes("/maps/") ? "venue-map.png" : `lot-${({ a: 1, b: 1, c: 2, d: 3, e: 1 })[rest.split("/").pop()[0]] ?? 1}.jpg`;
      return send(res, 200, img(file), file.endsWith(".png") ? "image/png" : "image/jpeg"), true;
    }
    if (mode === "fail") return send(res, 500, { message: "sample failure" }), true;
    const one = (p) => ({ path: p, signedURL: `/object/sign/event-media/${p}?token=mock`, error: null });
    return send(res, 200, rest ? { signedURL: one(rest).signedURL } : (body.paths ?? []).map(one)), true;
  }
  if (url.pathname.startsWith("/storage/v1/object/event-media/") && req.method === "POST") {
    return send(res, 200, { Id: randomUUID(), Key: url.pathname.slice("/storage/v1/object/".length) }), true;
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const name = url.pathname.slice("/rest/v1/rpc/".length);
    if (mode === "fail" && name.startsWith("auction")) return send(res, 500, { code: "XX000", message: "sample failure" }), true;
    const out = rpcC(name, body, baseTables);
    if (out === undefined) return false;
    if (out && typeof out === "object" && "__error" in out) return send(res, 400, { code: "P0001", message: out.__error }), true;
    return send(res, 200, out), true;
  }
  const table = url.pathname.slice("/rest/v1/".length);
  if (!url.pathname.startsWith("/rest/v1/") || !(table in t)) return false;
  if (mode === "fail" && table !== "producer_applications") return send(res, 500, { code: "XX000", message: "sample failure" }), true;
  const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  const now = new Date().toISOString();
  if (req.method === "GET") {
    const rows = query(t[table], url.searchParams);
    return send(res, 200, single ? rows[0] ?? null : rows), true;
  }
  if (req.method === "POST") {
    const list = (Array.isArray(body) ? body : [body]).map((r) => {
      const row = { id: randomUUID(), created_at: now, ...r };
      if (table === "event_saves") row.user_id = me;
      if (table === "result_uploads") Object.assign(row, { uploaded_by: me, status: "uploaded", published_at: null });
      if (table === "result_upload_rows") row.issues = row.issues ?? [];
      if (table === "event_auction_lots") Object.assign(row, { seller_id: me, status: "active", high_bid_cents: null, high_bidder_id: null, bid_count: 0, result: null, winner_id: null, closed_at: null, original_ends_at: row.ends_at });
      return row;
    }).filter((r) => !(table === "event_saves" && t.event_saves.some((s) => s.event_id === r.event_id && s.user_id === me)));
    t[table].push(...list);
    return send(res, 201, single ? list[0] ?? null : list), true;
  }
  if (req.method === "PATCH") {
    const hit = query(t[table], url.searchParams);
    hit.forEach((r) => Object.assign(r, body));
    return send(res, 200, single ? hit[0] ?? null : hit), true;
  }
  if (req.method === "DELETE") {
    const hit = new Set(query(t[table], url.searchParams));
    t[table] = t[table].filter((r) => !hit.has(r));
    if (table === "result_uploads") { const gone = new Set([...hit].map((u) => u.id)); t.result_upload_rows = t.result_upload_rows.filter((r) => !gone.has(r.upload_id)); }
    return send(res, 200, [...hit]), true;
  }
  return false;
}
