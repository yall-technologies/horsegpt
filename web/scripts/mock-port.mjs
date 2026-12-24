// Dev-only: the barn care (w2b), riding, events (c), race picks and stock (e) sample data and the Plans switch, on the real-name
// table engine in mock-real.mjs. The older stand-ins (mock-w2b, mock-riding, mock-c, mock-e) still make the sample rows and answer
// some functions; this file puts their rows in the engine's store (dropping any column the backend doesn't have, and any table that
// isn't in the backend) and answers the functions that exist in supabase/migrations. Sample data only.
//   GET /__w2b?missing=1|empty=1   barn care tables "not there yet" / no barn care rows
//   GET /__riding?missing=1|empty=1  the same for the riding tables;  GET /__weather?mode=normal|hot|cold|down|geodown
//   GET /__plan?mode=free|plus|break|leaving|seat|fail|normal   what my_plan, my_plan_change and plans answer
//   GET /__c?mode=normal|empty|fail   event visit, timing files, producer rows (the auction tables are not in the backend yet)
//   GET /__e?mode=normal|empty|fail   race picks, stock, business enquiries (featured listings are not in the backend yet)
import { randomUUID } from "node:crypto";
import { SCHEMA, hasTable, rows, setRows } from "./mock-real.mjs";
import { W2B_TABLES, afterW2bWrite, rpcW2b, w2bTables } from "./mock-w2b.mjs";
import { RIDING_TABLES, ridingTables, weatherRoute } from "./mock-riding.mjs";
import { cTables } from "./mock-c.mjs";
import { eSeed } from "./mock-e.mjs";

/** What the old stand-ins made that the backend has no table or column for (printed once at start, listed by /__port). */
export const left = { tables: new Set(), columns: {} };
const state = { w2bGone: false, ridingGone: false, plan: null, c: "normal", e: "normal" };
const storeProxy = new Proxy({}, { get: (_, k) => rows(String(k)), has: (_, k) => hasTable(String(k)) });

function clean(table, list) {
  const cols = SCHEMA.tables[table];
  return list.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) { if (cols.includes(k)) o[k] = v; else (left.columns[table] ??= new Set()).add(k); }
    return o;
  });
}
function put(table, list, { merge = false } = {}) {
  if (!hasTable(table)) { if (list.length) left.tables.add(table); return; }
  const next = clean(table, list);
  if (!merge) return setRows(table, next);
  const ids = new Set(next.map((r) => r.id));
  setRows(table, [...rows(table).filter((r) => !ids.has(r.id)), ...next]);
}

// ---------------------------------------------------------------- seeding
export function seedW2b(me, mode = "normal") {
  const barn = rows("profiles").find((p) => p.kind === "farm" && p.owner_id === me)?.id ?? null;
  const t = w2bTables(me, mode, barn);
  for (const k of W2B_TABLES) put(k, t[k]);
}
export function seedRiding(me, mode = "normal") {
  const t = ridingTables(me, mode);
  for (const k of RIDING_TABLES) put(k, t[k]);
}
let eForm = [];
export function seedC(me) {
  const base = { events: rows("events"), entries: rows("entries"), results: rows("results") };
  const t = cTables(base, me, state.c);
  // The seed adds fields the backend's events table doesn't have; keep only the real ones.
  setRows("events", clean("events", base.events));
  for (const [k, list] of Object.entries(t)) put(k, list);
}
export function seedE(me) {
  const { __form, ...t } = eSeed(me, state.e === "fail" ? "normal" : state.e);
  eForm = __form;
  for (const [k, list] of Object.entries(t)) put(k, list);
}
// Plans page: what the member sees for each /__plan mode.
// photos and PDFs a day, deep answers a day, paper reads a day, research a month, model choice, priority, storage GB (as in the database)
const PLAN_LIMITS = { free: [1, 0, 10, 0, false, "none", 5], starter: [5, 10, 25, 2, false, "none", 25], plus: [25, null, 100, 10, true, "none", 100],
  pro: [100, null, 300, 50, true, "busy", 500], max: [200, null, 600, 150, true, "first", 1000], business: [25, null, 100, 10, true, "none", 100] };
const planLimits = ([photo_pdf_per_day, deep_per_day, paper_reads_per_day, research_per_month, model_choice, priority, storage_gb]) =>
  ({ photo_pdf_per_day, deep_per_day, paper_reads_per_day, research_per_month, model_choice, priority, storage_gb });
const PLAN_ROWS = [
  ["free", "Free", "Try HorseGPT with a few questions a day.", 0, 0, false, 3, false, false, 10],
  ["starter", "Starter", "For riders who ask a question most days.", 800, 8000, false, 30, false, false, 20],
  ["plus", "Plus", "For riders, owners and breeders who use HorseGPT every day.", 2000, 20000, false, 100, false, true, 30],
  ["pro", "Pro", "For trainers and busy barns.", 10000, 100000, false, 300, false, false, 40],
  ["max", "Max", "For the heaviest users (fair use).", 20000, 200000, false, 600, true, false, 50],
  ["business", "Business", "For farms and businesses with a team.", 2500, 25000, true, 100, false, false, 60],
].map(([slug, name, tagline, price_cents, yearly_price_cents, per_seat, daily_cap, fair_use, recommended, sort]) =>
  ({ slug, name, tagline, price_cents, yearly_price_cents, per_seat, price_note: per_seat ? "Per seat" : null, daily_cap, fair_use, recommended, active: true, sort, ...planLimits(PLAN_LIMITS[slug]) }));
export function seedPlans() { if (!rows("plans").length) put("plans", PLAN_ROWS); }
function myPlan() {
  const base = { plan_slug: "free", plan_name: "Free", source: "free", status: "active", billing_interval: null, daily_cap: 3, questions_used_today: 0, questions_left_today: 3,
    resets_at: null, current_period_end: null, cancel_at: null, cancel_at_period_end: false, trial_end: null, grace_until: null, seats: null, subscription_id: null };
  if (["plus", "leaving", "seat"].includes(state.plan)) {
    const seat = state.plan === "seat";
    return [{ ...base, plan_slug: seat ? "business" : "plus", plan_name: seat ? "Business" : "Plus", source: seat ? "seat" : "subscription", billing_interval: "month", daily_cap: 100,
      questions_used_today: 2, questions_left_today: 98, current_period_end: "2027-01-16T00:00:00Z", seats: seat ? 5 : 1 }];
  }
  return [base];
}

/** The payer's own choices: "break" is inside a break (so my_plan says Free), "leaving" has cancelled. */
function myPlanChange() {
  if (!["plus", "break", "leaving"].includes(state.plan)) return [];
  const rest = state.plan === "break", leaving = state.plan === "leaving";
  return [{ plan_name: "Plus", status: "active", reasons: ["too_expensive", "unused", "other"], break_months: rest || leaving ? [] : [1, 2, 3], ends_at: "2027-01-16T00:00:00Z",
    cancelling: leaving, pause_from: rest ? "2026-12-16T00:00:00Z" : null, pause_until: rest ? "2027-02-15T23:00:00Z" : null, on_break: rest }];
}

// ---------------------------------------------------------------- functions
const W2B_FNS = ["checklist_progress", "checklist_tick", "checklist_all_done", "feed_board", "feed_tick", "inventory_low"];
const WHO = { "00000000-0000-4000-8000-0000000000a1": "A. B. · #2001", "00000000-0000-4000-8000-0000000000a2": "C. D. · #2002", "00000000-0000-4000-8000-0000000000a3": "E. F. · #2003" };
const whoOf = (me, id) => (id === me ? "S. R. · #1024" : WHO[id] ?? "G. H. · #2004");
const finishOf = (card) => Object.fromEntries(rows("race_entries").filter((e) => e.card_id === card && e.finish_pos).map((e) => [e.id, e.finish_pos]));
const EPICK = (p) => ({ win_entry: p.win_entry, place_entry: p.place_entry, show_entry: p.show_entry, exacta_first: p.exacta_first, exacta_second: p.exacta_second });

/** Answer a function, or return undefined when it isn't one of ours. Errors come back as { __error }. `missing` means "not there yet". */
export const missing = Symbol("missing");
export function rpcPort(name, b, me) {
  if (state.w2bGone && W2B_FNS.includes(name)) return missing;
  const w2 = rpcW2b(name, b, storeProxy);
  if (w2 !== undefined) return w2;
  switch (name) {
    case "my_plan": return state.plan === "fail" ? { __fail: true } : state.plan ? myPlan() : undefined;
    case "my_plan_change": return myPlanChange();
    case "admin_cancel_reasons": return [{ reason: "unused", people: 2, notes: ["Sold my mare."] }, { reason: "not_given", people: 1, notes: [] }];
    case "can_run_event": return rows("events").find((e) => e.id === b.p_event)?.owner_id === me;
    case "timing_upload_publish": {
      const u = rows("result_uploads").find((x) => x.id === b.p_upload);
      if (!u || u.status !== "uploaded") return { __error: "HG_BAD_STATUS" };
      const list = rows("result_upload_rows").filter((r) => r.upload_id === u.id);
      if (list.some((r) => (r.issues ?? []).length || r.match_status === "needs_review")) return { __error: "HG_ROWS_NEED_REVIEW" };
      for (const r of list) rows("results").push({ id: randomUUID(), event_id: u.event_id, class_id: r.class_id ?? null, place: r.place ?? null, horse_name: r.horse_name, rider_name: r.rider_name ?? null,
        time_text: r.time_text ?? null, status: "official", created_at: new Date().toISOString() });
      Object.assign(u, { status: "published", published_at: new Date().toISOString() });
      return "published";
    }
    case "race_card_picks": return state.e === "fail" ? { __fail: true } : rows("race_picks").filter((p) => p.card_id === b.p_card)
      .map((p) => ({ id: p.id, user_id: p.user_id, who: whoOf(me, p.user_id), is_me: p.user_id === me, ...EPICK(p), note: p.note ?? null, updated_at: p.updated_at }))
      .sort((a, c) => Number(c.is_me) - Number(a.is_me));
    case "race_leaderboard_rows": return state.e === "fail" ? { __fail: true } : rows("race_picks").filter((p) => rows("race_cards").find((c) => c.id === p.card_id)?.status === "official")
      .map((p) => ({ card_id: p.card_id, user_id: p.user_id, who: whoOf(me, p.user_id), is_me: p.user_id === me, ...EPICK(p), finish: finishOf(p.card_id) }));
    case "race_entry_form": return state.e === "fail" ? { __fail: true } : eForm.filter((f) => rows("race_entries").some((e) => e.id === f.entry_id && e.card_id === b.p_card));
    case "race_card_results": {
      if (state.e === "fail") return { __fail: true };
      for (const e of rows("race_entries").filter((x) => x.card_id === b.p_card)) e.finish_pos = b.p_finish?.[e.id] ?? null;
      const c = rows("race_cards").find((x) => x.id === b.p_card); if (c) c.status = "official";
      return null;
    }
    case "business_enquiry_create": {
      if (state.e === "fail") return { __fail: true };
      const id = randomUUID();
      put("business_enquiries", [{ id, user_id: me, org_name: b.p_org, org_type: b.p_type, wants: b.p_wants ?? [], size: b.p_size || null, message: b.p_message, status: "new",
        support_ticket_id: randomUUID(), admin_note: null, created_at: new Date().toISOString() }], { merge: true });
      return id;
    }
    default: return undefined;
  }
}

/** After a write to a table: fill what the database fills itself (stock days left, defaults). */
export function afterWrite(table) { afterW2bWrite(table, rows(table)); }

/** Before a table request: "not there yet" and "sample failure" switches. Returns [status, body] or undefined. */
export function gateTable(table, method) {
  const nope = [404, { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` }];
  if (state.w2bGone && W2B_TABLES.includes(table)) return nope;
  if (state.ridingGone && RIDING_TABLES.includes(table)) return nope;
  if (state.plan === "fail" && table === "plans" && method === "GET") return [500, { code: "XX000", message: "sample failure" }];
  if (state.c === "fail" && ["event_ticket_types", "event_visit_info", "venue_map_pins", "event_saves", "event_streams", "event_schedule", "result_uploads", "result_upload_rows"].includes(table)) return [500, { code: "XX000", message: "sample failure" }];
  if (state.e === "fail" && ["race_cards", "race_entries", "race_picks", "stock_animals", "stock_use_log", "stock_health_notes", "business_enquiries"].includes(table)) return [500, { code: "XX000", message: "sample failure" }];
  return undefined;
}

/** The switch routes and the weather/geo stand-in. Returns [status, body] when it answered. */
export function routePort(url, base, me) {
  const q = url.searchParams;
  switch (url.pathname) {
    case "/__w2b": state.w2bGone = q.get("missing") === "1"; if (q.get("empty") === "1") seedW2b(me, "empty"); return [200, { w2bGone: state.w2bGone }];
    case "/__riding": state.ridingGone = q.get("missing") === "1"; if (q.get("empty") === "1") seedRiding(me, "empty"); else if (q.get("empty") === "0") seedRiding(me); return [200, { ridingGone: state.ridingGone }];
    case "/__plan": state.plan = q.get("mode") === "normal" ? null : q.get("mode"); return [200, { planMode: state.plan }];
    case "/__c": state.c = q.get("mode") ?? "normal"; seedC(me); return [200, { mode: state.c }];
    case "/__e": state.e = q.get("mode") ?? "normal"; seedE(me); return [200, { mode: state.e }];
    case "/__port": return [200, { tablesLeftOut: [...left.tables], columnsLeftOut: Object.fromEntries(Object.entries(left.columns).map(([k, v]) => [k, [...v]])) }];
    default: return weatherRoute(url, base);
  }
}
