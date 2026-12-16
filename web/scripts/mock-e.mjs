// Dev-only sample data for group E screens (race picks, cattle and stock, for sale / featured, business enquiries),
// served by scripts/mock-supabase.mjs. Sample names only. Never used in production or CI.
//   GET /__e?mode=normal|empty|fail   switch the sample data (fail: these tables answer with a server error)
import { randomUUID } from "node:crypto";
import { query } from "./mock-care.mjs";

const day = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + n * 86_400_000));
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const OTHER = ["00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2", "00000000-0000-4000-8000-0000000000a3"];
const WHO = { [OTHER[0]]: "A. B. · #2001", [OTHER[1]]: "C. D. · #2002", [OTHER[2]]: "E. F. · #2003" };
export const E_IDS = { card: "e0000000-0000-4000-8000-000000000001", past: "e0000000-0000-4000-8000-000000000002", steer: "e0000000-0000-4000-8000-000000000011" };

function seed(userId, mode) {
  const t = { race_cards: [], race_entries: [], race_picks: [], stock_animals: [], stock_use_log: [], stock_health_notes: [],
    featured_kinds: [], featured_placements: [], business_enquiries: [], __form: [] };
  t.featured_kinds.push({ kind: "horse_sale", label: "Horse for sale or lease", price_7_cents: 500, price_30_cents: 1500, active: true },
    { kind: "stock_sale", label: "Cattle or stock for sale", price_7_cents: 500, price_30_cents: 1500, active: true });
  if (mode === "empty") return t;
  const card = (id, track, d, no, dist, surface, type, status, by, horses) => {
    t.race_cards.push({ id, track, race_date: d, race_no: no, distance: dist, surface, race_type: type, status, created_by: by, results_at: null, created_at: ago(30) });
    return horses.map(([n, name, j, tr, ml, fin, scr]) => {
      const e = { id: randomUUID(), card_id: id, program_no: n, horse_name: name, jockey: j, trainer: tr, morning_line: ml, animal_id: null, scratched: Boolean(scr), finish_pos: fin ?? null, created_at: ago(30) };
      t.race_entries.push(e);
      return e.id;
    });
  };
  const e = card(E_IDS.card, "Sample Downs", day(0), 5, "6 f", "dirt", "Allowance", "open", userId, [
    ["1", "Sample Dancer", "Sample Jockey", "Sample Trainer", "5-2"], ["2", "Sample Comet", "Sample Rider", "Sample Barn", "3-1"],
    ["3", "Sample Dust Devil", "Sample Jockey Two", "Sample Trainer", "8-1"], ["4", "Sample Prairie Wind", null, "Sample Stables", "12-1"],
    ["5", "Sample Red Clay", "Sample Rider", "Sample Barn", "6-1", null, true], ["6", "Sample Midnight Run With A Very Long Name", "Sample Jockey", "Sample Stables", "9-5"],
  ]);
  const p = card(E_IDS.past, "Sample Park", day(-3), 2, "1 1/16 mi", "turf", "Maiden", "official", OTHER[0], [
    ["1", "Sample Sunrise", "Sample Jockey", "Sample Trainer", "2-1", 2], ["2", "Sample Thunder", "Sample Rider", "Sample Barn", "4-1", 1],
    ["3", "Sample Bluebonnet", null, null, "6-1", 3], ["4", "Sample Mesa", null, null, "10-1", 4],
  ]);
  card(randomUUID(), "Sample Downs", day(2), 1, "5 1/2 f", "dirt", "Maiden claiming", "open", OTHER[1], [["1", "Sample Pecos", null, null, "3-1"], ["2", "Sample Llano", null, null, "5-1"]]);
  const pick = (card_id, user_id, w, pl, sh, x1, x2, note, h) => t.race_picks.push({ id: randomUUID(), card_id, user_id, win_entry: w, place_entry: pl, show_entry: sh, exacta_first: x1, exacta_second: x2, note, updated_at: ago(h) });
  pick(E_IDS.card, OTHER[0], e[5], e[0], e[1], e[5], e[0], "Fastest last two works, loves a fast track.", 3);
  pick(E_IDS.card, OTHER[1], e[0], e[5], e[2], null, null, "Sharp off a short rest.", 5);
  pick(E_IDS.past, userId, p[1], p[0], p[2], p[1], p[0], "Turf breeding all through the pedigree.", 80);
  pick(E_IDS.past, OTHER[0], p[0], p[1], p[3], p[0], p[1], null, 81);
  pick(E_IDS.past, OTHER[2], p[2], p[0], p[1], null, null, "Long shot, liked the post.", 82);
  t.__form.push({ entry_id: e[0], event_name: "Sample Spring Meet", event_date: day(-40), class_name: "Sample Allowance", place: 2, time_text: "1:10.84", money_cents: 0 },
    { entry_id: e[0], event_name: "Sample Winter Meet", event_date: day(-75), class_name: "Sample Maiden", place: 1, time_text: "1:11.20", money_cents: 0 },
    { entry_id: e[5], event_name: "Sample Fall Meet", event_date: day(-30), class_name: "Sample Allowance", place: 1, time_text: "1:09.95", money_cents: 0 });

  const stock = (id, tag, kind, use_for, sex, born_on, color, weight_lb, status = "active", for_sale = false, max = 8) =>
    t.stock_animals.push({ id, owner_id: userId, tag, kind, use_for, sex, born_on, color, weight_lb, notes: null, max_runs_per_day: max, status, status_on: status === "active" ? null : day(-20), for_sale, created_at: ago(500), updated_at: ago(5) });
  stock(E_IDS.steer, "A12", "cattle", "team_roping", "steer", day(-420), "Brindle", 480);
  stock(randomUUID(), "A14", "cattle", "team_roping", "steer", day(-400), "Red", 455);
  stock(randomUUID(), "B03", "cattle", "cutting", "heifer", day(-560), "Black baldy", 720, "active", true);
  stock(randomUUID(), "G7", "goat", "goat_tying", "wether", day(-300), "White and tan", 70, "resting");
  stock(randomUUID(), "A09", "cattle", "team_roping", "steer", day(-600), "Speckled", 610, "sold");
  const logUse = (stock_id, n, runs, what) => t.stock_use_log.push({ id: randomUUID(), stock_id, owner_id: userId, used_on: day(n), runs, what, notes: null, created_at: ago(-n * 24) });
  logUse(E_IDS.steer, 0, 7, "Practice"); logUse(E_IDS.steer, -1, 6, "Practice"); logUse(E_IDS.steer, -2, 8, "Jackpot"); logUse(E_IDS.steer, -5, 4, null);
  const a14 = t.stock_animals[1].id; logUse(a14, 0, 3, "Practice"); logUse(a14, -2, 5, "Jackpot");
  t.stock_health_notes.push({ id: randomUUID(), stock_id: E_IDS.steer, owner_id: userId, noted_on: day(-6), note: "Horn wraps replaced. Slight limp on left hind, watched for a day: sound.", created_at: ago(140) },
    { id: randomUUID(), stock_id: E_IDS.steer, owner_id: userId, noted_on: day(-40), note: "Wormed with pour-on.", created_at: ago(960) });

  t.featured_placements.push({ id: randomUUID(), kind: "stock_sale", item_id: t.stock_animals[2].id, owner_id: userId, title: "B03", days: 7, amount_cents: 500, status: "paid",
    stripe_session_id: "cs_test_sample123", featured_until: new Date(Date.now() + 5 * 86_400_000).toISOString(), created_at: ago(48) });
  t.business_enquiries.push({ id: randomUUID(), user_id: userId, org_name: "Sample Barrel Racing Association", org_type: "association", wants: ["branded_app", "entries_results"], size: "1000_10000",
    message: "We run 40 shows a year and want members to see draws and results on their phones.", status: "new", support_ticket_id: randomUUID(), admin_note: null, created_at: ago(26) });
  return t;
}

// Other members' listings for the for-sale list (sample horses).
const OTHER_LISTINGS = [
  { kind: "horse_sale", item_id: "e0000000-0000-4000-8000-000000000021", title: "Sample Smoke", detail: "For sale · Quarter Horse · gelding · Grullo · foaled 2016", is_mine: false, featured_until: new Date(Date.now() + 20 * 86_400_000).toISOString(), listed_at: ago(200) },
  { kind: "horse_sale", item_id: "e0000000-0000-4000-8000-000000000022", title: "Sample Belle", detail: "For lease · Paint · mare · Sorrel overo · foaled 2012", is_mine: false, featured_until: null, listed_at: ago(20) },
  { kind: "stock_sale", item_id: "e0000000-0000-4000-8000-000000000023", title: "Cattle lot S7", detail: "For sale · steer · Corriente · roping", is_mine: false, featured_until: null, listed_at: ago(60) },
];

export function eMock(userId, getCare) {
  let t = seed(userId, "normal");
  let fail = false;
  const TABLES = new Set(["race_cards", "race_entries", "race_picks", "stock_animals", "stock_use_log", "stock_health_notes", "featured_kinds", "featured_placements", "business_enquiries"]);
  const RPCS = new Set(["race_card_picks", "race_leaderboard_rows", "race_entry_form", "race_card_results", "featured_listings", "featured_start", "featured_set_session", "featured_confirm", "featured_active", "business_enquiry_create"]);

  function listings() {
    const care = getCare();
    const mineHorses = (care.animals ?? []).filter((a) => ["for_sale", "for_lease"].includes(a.sale_status)).map((a) => ({ kind: "horse_sale", item_id: a.id, title: a.barn_name || a.name,
      detail: [a.sale_status === "for_lease" ? "For lease" : "For sale", a.breed, a.sex, a.color, a.foal_year ? `foaled ${a.foal_year}` : null].filter(Boolean).join(" · "), is_mine: true, listed_at: ago(1) }));
    const mineStock = t.stock_animals.filter((s) => s.for_sale && ["active", "resting"].includes(s.status)).map((s) => ({ kind: "stock_sale", item_id: s.id, title: `Cattle ${s.tag}`.replace("Cattle", s.kind[0].toUpperCase() + s.kind.slice(1)),
      detail: ["For sale", s.sex, s.color, s.use_for?.replace("_", " ")].filter(Boolean).join(" · "), is_mine: true, listed_at: s.updated_at }));
    const feat = (l) => t.featured_placements.filter((p) => p.kind === l.kind && p.item_id === l.item_id && p.status === "paid" && p.featured_until > new Date().toISOString()).map((p) => p.featured_until).sort().pop() ?? null;
    return [...mineHorses, ...mineStock].map((l) => ({ ...l, featured_until: feat(l) })).concat(OTHER_LISTINGS);
  }

  function rpc(name, body) {
    switch (name) {
      case "race_card_picks": return t.race_picks.filter((p) => p.card_id === body.p_card).map((p) => ({ ...p, who: p.user_id === userId ? "S. R. · #1024" : WHO[p.user_id], is_me: p.user_id === userId }))
        .sort((a, b) => Number(b.is_me) - Number(a.is_me));
      case "race_leaderboard_rows": return t.race_picks.filter((p) => t.race_cards.find((c) => c.id === p.card_id)?.status === "official").map((p) => ({
        ...p, who: p.user_id === userId ? "S. R. · #1024" : WHO[p.user_id], is_me: p.user_id === userId,
        finish: Object.fromEntries(t.race_entries.filter((e) => e.card_id === p.card_id && e.finish_pos).map((e) => [e.id, e.finish_pos])) }));
      case "race_entry_form": return t.__form.filter((f) => t.race_entries.some((e) => e.id === f.entry_id && e.card_id === body.p_card));
      case "race_card_results": {
        for (const e of t.race_entries.filter((x) => x.card_id === body.p_card)) e.finish_pos = body.p_finish?.[e.id] ?? null;
        const c = t.race_cards.find((x) => x.id === body.p_card); if (c) c.status = "official";
        return null;
      }
      case "featured_listings": return listings().filter((l) => !body.p_kind || l.kind === body.p_kind)
        .sort((a, b) => String(b.featured_until ?? "").localeCompare(String(a.featured_until ?? "")) || b.listed_at.localeCompare(a.listed_at));
      case "featured_active": return [];
      case "featured_start": {
        const l = listings().find((x) => x.kind === body.p_kind && x.item_id === body.p_item && x.is_mine);
        if (!l) return { __error: "HG_NOT_YOURS: that listing is not yours or is not for sale" };
        const row = { id: randomUUID(), kind: body.p_kind, item_id: body.p_item, owner_id: userId, title: l.title, days: body.p_days, amount_cents: body.p_days === 7 ? 500 : 1500, status: "pending", stripe_session_id: null, featured_until: null, created_at: new Date().toISOString() };
        t.featured_placements.push(row);
        return [{ id: row.id, title: row.title, amount_cents: row.amount_cents, days: row.days }];
      }
      case "featured_set_session": { const p = t.featured_placements.find((x) => x.id === body.p_id); if (p) p.stripe_session_id = body.p_session; return null; }
      case "featured_confirm": {
        const p = t.featured_placements.find((x) => x.id === body.p_id);
        if (!p || p.stripe_session_id !== body.p_session) return { __error: "HG_NOT_PENDING: that payment does not match" };
        p.status = "paid"; p.featured_until = new Date(Date.now() + p.days * 86_400_000).toISOString();
        return p.featured_until;
      }
      case "business_enquiry_create": {
        const id = randomUUID();
        t.business_enquiries.unshift({ id, user_id: userId, org_name: body.p_org, org_type: body.p_type, wants: body.p_wants ?? [], size: body.p_size || null, message: body.p_message, status: "new", support_ticket_id: randomUUID(), admin_note: null, created_at: new Date().toISOString() });
        return id;
      }
    }
    return [];
  }

  return function handle(req, url, body, send) {
    if (url.pathname === "/__e") {
      const mode = url.searchParams.get("mode") ?? "normal";
      t = seed(userId, mode === "fail" ? "normal" : mode);
      fail = mode === "fail";
      send(200, { mode });
      return true;
    }
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.slice("/rest/v1/rpc/".length);
      if (!RPCS.has(name)) return false;
      if (fail && name !== "featured_start") { send(500, { code: "XX000", message: "sample failure" }); return true; }
      const out = rpc(name, body);
      if (out && typeof out === "object" && "__error" in out) send(400, { message: out.__error });
      else send(200, out);
      return true;
    }
    const table = url.pathname.slice("/rest/v1/".length);
    if (!url.pathname.startsWith("/rest/v1/") || !TABLES.has(table)) return false;
    if (fail) { send(500, { code: "XX000", message: "sample failure" }); return true; }
    const rows = t[table];
    const now = new Date().toISOString();
    if (req.method === "GET") { const r = query(rows, url.searchParams); send(200, single ? r[0] ?? null : r); return true; }
    if (req.method === "POST") {
      const list = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: now, updated_at: now, ...r }));
      const out = [];
      for (const r of list) {
        if (table === "race_picks") {
          const old = rows.find((p) => p.card_id === r.card_id && p.user_id === r.user_id);
          if (old) { Object.assign(old, r, { id: old.id, updated_at: now }); out.push(old); continue; }
        }
        if (table === "stock_animals") {
          r.status ??= "active"; r.status_on ??= null;
          if (rows.some((s) => s.owner_id === r.owner_id && s.tag.toLowerCase() === r.tag.toLowerCase())) { send(409, { code: "23505", message: "duplicate key value violates unique constraint \"stock_animals_tag_idx\"" }); return true; }
        }
        if (table === "race_entries") { r.scratched ??= false; r.finish_pos ??= null; r.animal_id ??= null; }
        if (table === "race_cards") r.status ??= "open";
        rows.push(r); out.push(r);
      }
      send(201, single ? out[0] : out);
      return true;
    }
    if (req.method === "PATCH") { const hit = query(rows, url.searchParams); hit.forEach((r) => Object.assign(r, body, { updated_at: now })); send(200, single ? hit[0] ?? null : hit); return true; }
    if (req.method === "DELETE") {
      const hit = new Set(query(rows, url.searchParams));
      t[table] = rows.filter((r) => !hit.has(r));
      if (table === "race_cards") { const ids = new Set([...hit].map((c) => c.id)); t.race_entries = t.race_entries.filter((e) => !ids.has(e.card_id)); t.race_picks = t.race_picks.filter((p) => !ids.has(p.card_id)); }
      if (table === "stock_animals") { const ids = new Set([...hit].map((c) => c.id)); t.stock_use_log = t.stock_use_log.filter((e) => !ids.has(e.stock_id)); t.stock_health_notes = t.stock_health_notes.filter((e) => !ids.has(e.stock_id)); }
      send(204);
      return true;
    }
    return false;
  };
}
