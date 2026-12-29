// Dev/test stand-in for the barn care screens (wave 2, group b): checklists, stalls and pastures, feed board, stock, tack.
// Rows live in the `care` tables of scripts/mock-supabase.mjs (so GET /__care?mode=... resets them too); this file makes
// the sample rows and answers the database functions the screens call.
//   GET /__w2b?missing=1   the barn care tables answer "not there yet"
//   GET /__w2b?empty=1     remove the sample barn care rows
import { randomUUID } from "node:crypto";
import { cardRow } from "./mock-horse-card.mjs";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = ymd(new Date());
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const H = { dash: "11111111-1111-4111-8111-000000000001", rio: "11111111-1111-4111-8111-000000000002", pepper: "11111111-1111-4111-8111-000000000003", tuff: "11111111-1111-4111-8111-000000000004", blue: "11111111-1111-4111-8111-000000000005" };
const HAND = "22222222-2222-4222-8222-000000000009"; // a second team member (staff)
const at = (day, hm) => new Date(`${day}T${hm}:00-06:00`).toISOString(); // December in Chicago is UTC-6
// care_records and calendar_events are listed so the sample flags, chores and shifts below replace the older sample rows.
export const W2B_TABLES = ["checklists", "checklist_ticks", "barn_places", "place_assignments", "turnout_groups", "feed_plans", "feed_items", "feed_ticks", "inventory_items", "equipment", "barn_horses",
  "time_entries", "barn_messages", "calendar_events", "calendar_occurrences", "care_records"];

export function w2bTables(userId, mode = "normal", barnId = null) {
  const t = Object.fromEntries(W2B_TABLES.map((k) => [k, []]));
  if (mode === "empty") return t;
  const now = new Date().toISOString();
  const cl = (name, time, labels, due = null) => {
    const id = randomUUID();
    t.checklists.push({ id, created_by: userId, barn_id: barnId, name, time_of_day: time, days: [0, 1, 2, 3, 4, 5, 6], active: true, created_at: now, updated_at: now,
      items: labels.map((raw) => { const perHorse = raw.endsWith(" *"); const label = raw.replace(/ \*$/, ""); return { key: label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 18), label, ...(perHorse ? { perHorse: true } : {}), ...(due ? { due } : {}) }; }) });
    return id;
  };
  const morning = cl("Morning rounds", "morning", ["Check every horse over *", "Fresh water in every trough", "Morning feed", "Turn out", "Pick stalls"], "10:00");
  cl("Evening rounds", "evening", ["Bring horses in", "Evening feed", "Check blankets", "Lock up tack room"], "23:59");
  for (const back of [1, 2, 3]) for (const l of t.checklists) for (const i of l.items) if (!(back === 3 && i.key === "pick-stalls")) t.checklist_ticks.push({ id: randomUUID(), checklist_id: l.id, item_key: i.key, on_date: addDays(TODAY, -back), done_by: userId, done_at: at(addDays(TODAY, -back), "08:15"), something_different: false });
  for (const k of ["check-every-horse-over", "fresh-water-in-every-trough"]) t.checklist_ticks.push({ id: randomUUID(), checklist_id: morning, item_key: k, on_date: TODAY, done_by: userId, done_at: now, something_different: false });

  const place = (kind, name, capacity = null, notes = null) => { const id = randomUUID(); t.barn_places.push({ id, barn_id: barnId, kind, name, capacity, notes, created_by: userId, created_at: now }); return id; };
  const s1 = place("stall", "Stall 1", 1), s2 = place("stall", "Stall 2", 1), s3 = place("stall", "Stall 3", 1);
  const north = place("pasture", "North pasture", 4, "Shade trees and a pond. Check the gate latch.\nRest days: 21");
  const south = place("pasture", "South pasture", 4, "Rest days: 21");
  place("arena", "Indoor arena");
  const stay = (place_id, animal, startsOn, endsOn = null) => t.place_assignments.push({ id: randomUUID(), place_id, barn_id: barnId, animal_id: H[animal], starts_on: startsOn, ends_on: endsOn, created_by: userId, created_at: now });
  stay(s1, "dash", addDays(TODAY, -90)); stay(s2, "rio", addDays(TODAY, -40)); stay(north, "pepper", addDays(TODAY, -10));
  stay(south, "tuff", addDays(TODAY, -100), addDays(TODAY, -30));
  stay(s3, "pepper", addDays(TODAY, -70), addDays(TODAY, -10)); stay(north, "pepper", addDays(TODAY, -120), addDays(TODAY, -71));
  t.turnout_groups.push({ id: randomUUID(), barn_id: barnId, name: "Geldings, morning", place_id: north, days: [1, 2, 3, 4, 5], out_at: "08:00:00", in_at: "15:30:00", animal_ids: [H.dash, H.tuff, H.blue], notes: "Dash first, he is slow to settle.", created_by: userId, created_at: now });
  t.turnout_groups.push({ id: randomUUID(), barn_id: barnId, name: "Mares, midday", place_id: north, days: [1, 2, 3, 4, 5], out_at: "10:00:00", in_at: "14:00:00", animal_ids: [H.rio, H.pepper], notes: null, created_by: userId, created_at: now });
  t.care_records.push({ id: randomUUID(), animal_id: H.tuff, area_code: "barn", kind: "turnout_note", occurred_on: addDays(TODAY, -5), title: "Turnout notes", details: { flags: ["kicker"] }, created_by: userId, created_at: now });
  t.care_records.push({ id: randomUUID(), animal_id: H.rio, area_code: "barn", kind: "turnout_note", occurred_on: addDays(TODAY, -2), title: "Turnout notes", details: { flags: ["in_season"] }, created_by: userId, created_at: now });

  const plan = (animal, time, items) => {
    const id = randomUUID();
    t.feed_plans.push({ id, animal_id: H[animal], feeding_time: time, notes: null, created_by: userId, created_at: now, updated_at: now });
    for (const [kind, product, amount, unit, soaked] of items) t.feed_items.push({ id: randomUUID(), plan_id: id, kind, product, amount, unit, soaked: !!soaked, starts_on: null, stops_on: null, nutrients: null, notes: null, created_by: userId, created_at: at(addDays(TODAY, -30), "09:00") });
    return id;
  };
  const dm = plan("dash", "morning", [["hay", "Coastal hay", 2, "flakes"]]);
  // Dash's grain went from 3 lb to 1 lb today (the board says "NEW: 2 lb less grain").
  const oldGrain = randomUUID();
  t.feed_items.push({ id: oldGrain, plan_id: dm, kind: "grain", product: "Ration balancer", amount: 3, unit: "lb", soaked: false, starts_on: null, stops_on: addDays(TODAY, -1), nutrients: null, notes: null, created_by: userId, created_at: at(addDays(TODAY, -40), "09:00") });
  t.feed_items.push({ id: randomUUID(), plan_id: dm, kind: "grain", product: "Ration balancer", amount: 1, unit: "lb", soaked: false, starts_on: TODAY, stops_on: null,
    nutrients: { replaces: oldGrain, was: { product: "Ration balancer", amount: 3, unit: "lb", soaked: false } }, notes: null, created_by: HAND, created_at: now });
  plan("dash", "evening", [["hay", "Coastal hay", 2, "flakes"]]);
  plan("rio", "morning", [["hay", "Coastal hay", 2, "flakes"], ["supplement", "Joint supplement", 1, "scoop"]]);
  plan("rio", "evening", [["hay", "Coastal hay", 2, "flakes"], ["grain", "Senior feed", 2, "lb", true]]);
  plan("pepper", "morning", [["hay", "Coastal hay", 3, "flakes"]]);
  plan("pepper", "evening", [["hay", "Coastal hay", 3, "flakes"]]);
  t.feed_ticks.push({ id: randomUUID(), plan_id: dm, on_date: TODAY, note: null, ate_all: null, done_by: userId, done_at: now });

  const stock = (name, kind, unit, on_hand, use_per_day, reorder_days = 7, notes = null) => t.inventory_items.push({ id: randomUUID(), created_by: userId, barn_id: barnId, kind, name, unit, on_hand, use_per_day, reorder_days,
    days_left: use_per_day > 0 ? Math.round((on_hand / use_per_day) * 10) / 10 : null, last_counted_at: now, notes, created_at: now, updated_at: now });
  stock("Coastal hay", "hay", "bales", 12, 3);
  stock("Ration balancer", "grain", "bags", 2, 0.25, 7);
  stock("Pine shavings", "bedding", "bags", 40, 4, 5);
  stock("Joint supplement", "supplement", "scoops", 30, 1, 10, "Rio only");
  stock("Fly spray", "fly_control", "bottles", 1, null);

  const tack = (kind, name, animal, details, serial = null, notes = null) => t.equipment.push({ id: randomUUID(), created_by: userId, barn_id: barnId, kind, name, serial, details, photo_paths: [], animal_id: animal ? H[animal] : null, notes, created_at: now, updated_at: now });
  tack("saddle", "Western barrel saddle, 14 inch", "pepper", { brand: "Sample Saddle Co.", size: "14 in", fit: "Wide tree, thick wool pad. Sits level; a little tight at the wither in spring.", fit_on: addDays(TODAY, -30) }, "SS-1042");
  tack("saddle", "All-purpose saddle", "dash", { brand: "Sample English", size: "17 in", fit: "Medium tree. Needs a half pad on the left." , fit_on: addDays(TODAY, -90) });
  tack("bridle", "Leather headstall", null, {});
  tack("blanket", "Medium turnout blanket", "rio", { size: "78" });
  // Team: a second person, a repeating chore, this week's shifts, hours, and a hand-off note.
  const sunday = addDays(TODAY, -new Date(`${TODAY}T12:00:00Z`).getUTCDay());
  const ev = (title, day, hm, assignees, extra = {}) => t.calendar_events.push({ id: randomUUID(), barn_id: barnId, animal_id: null, area_code: "barn", kind: "chore", title, notes: null, starts_at: at(day, hm), ends_at: null, all_day: false, tz: TZ,
    repeat_freq: "none", repeat_interval: 1, repeat_byday: null, repeat_count: null, repeat_until: null, source_table: null, source_id: null, status: "open", assignees, visibility: "shared", created_by: userId, created_at: now, ...extra });
  ev("Evening feed", addDays(TODAY, -3), "17:00", [HAND], { repeat_freq: "daily" });
  ev("Scrub water troughs", addDays(TODAY, -7), "09:00", [], { repeat_freq: "weekly", repeat_byday: [1, 4] });
  ev("Check the hay count", TODAY, "11:00", [userId]);
  ev("Morning shift", addDays(sunday, 1), "07:00", [HAND], { kind: "shift", area_code: "staff", ends_at: at(addDays(sunday, 1), "15:00") });
  // Hours are kept for today, so "Sample H." and the owner stay in "Hours this week" on every day, including Sunday
  // (the week starts on Sunday, so "yesterday" on a Sunday belongs to last week).
  t.time_entries.push({ id: randomUUID(), barn_id: barnId, user_id: HAND, clock_in: at(TODAY, "07:00"), clock_out: at(TODAY, "15:30"), note: null, created_at: now });
  t.time_entries.push({ id: randomUUID(), barn_id: barnId, user_id: userId, clock_in: at(TODAY, "08:00"), clock_out: at(TODAY, "12:00"), note: null, created_at: now });
  t.barn_messages.push({ id: randomUUID(), barn_id: barnId, sender_id: HAND, to_user_id: null, animal_id: null, body: "Hand-off: Rio left half her hay last night. Blue's water bucket leaks.", created_at: at(addDays(TODAY, -1), "15:20") });
  return t;
}

const ok = (care, name) => care[name] ?? [];
/** Database functions for the barn care screens. Returns undefined when `name` isn't one of ours. */
export function rpcW2b(name, b, care) {
  switch (name) {
    case "checklist_progress": {
      const date = b.p_date ?? TODAY;
      return ok(care, "checklists").filter((c) => c.active).map((c) => ({
        checklist_id: c.id, name: c.name, time_of_day: c.time_of_day,
        done: new Set(ok(care, "checklist_ticks").filter((t) => t.checklist_id === c.id && t.on_date === date).map((t) => t.item_key)).size,
        total: c.items.length, something_different: ok(care, "checklist_ticks").some((t) => t.checklist_id === c.id && t.on_date === date && t.something_different),
      }));
    }
    case "checklist_tick": {
      const c = ok(care, "checklists").find((x) => x.id === b.p_checklist);
      if (!c || !c.items.some((i) => i.key === b.p_item_key)) return { __error: "HG_NOT_FOUND: no such checklist item" };
      const date = b.p_date ?? TODAY;
      if (ok(care, "checklist_ticks").some((t) => t.checklist_id === c.id && t.item_key === b.p_item_key && t.on_date === date)) return false;
      care.checklist_ticks.push({ id: randomUUID(), checklist_id: c.id, item_key: b.p_item_key, on_date: date, note: b.p_note ?? null, something_different: !!b.p_something_different, done_by: care.animals[0]?.owner_id ?? null, done_at: new Date().toISOString() });
      return true;
    }
    case "checklist_all_done": {
      const c = ok(care, "checklists").find((x) => x.id === b.p_checklist);
      if (!c) return { __error: "HG_NOT_FOUND: no such checklist" };
      const date = b.p_date ?? TODAY;
      let n = 0;
      for (const i of c.items) if (!care.checklist_ticks.some((t) => t.checklist_id === c.id && t.item_key === i.key && t.on_date === date)) {
        care.checklist_ticks.push({ id: randomUUID(), checklist_id: c.id, item_key: i.key, on_date: date, note: b.p_note ?? null, something_different: !!b.p_something_different, done_by: care.animals[0]?.owner_id ?? null, done_at: new Date().toISOString() }); n++;
      }
      return n;
    }
    case "feed_board": {
      const date = b.p_date ?? TODAY;
      const order = { morning: 1, noon: 2, evening: 3, night: 4 };
      return ok(care, "feed_plans").map((p) => {
        const a = care.animals.find((x) => x.id === p.animal_id);
        const tk = ok(care, "feed_ticks").find((t) => t.plan_id === p.id && t.on_date === date);
        return { animal_id: p.animal_id, name: a ? (a.barn_name || a.name) : "A horse", feeding_time: p.feeding_time, plan_id: p.id,
          items: ok(care, "feed_items").filter((i) => i.plan_id === p.id && (!i.starts_on || i.starts_on <= date) && (!i.stops_on || i.stops_on >= date)).map((i) => ({ kind: i.kind, product: i.product, amount: i.amount, unit: i.unit, soaked: i.soaked })),
          ticked: !!tk, ate_all: tk?.ate_all ?? null, note: tk?.note ?? null };
      }).filter((r) => care.animals.some((a) => a.id === r.animal_id)).sort((x, y) => order[x.feeding_time] - order[y.feeding_time] || x.name.localeCompare(y.name));
    }
    case "feed_tick": {
      const date = b.p_date ?? TODAY;
      if (!ok(care, "feed_plans").some((p) => p.id === b.p_plan)) return { __error: "HG_NOT_FOUND: no such feed plan" };
      if (care.feed_ticks.some((t) => t.plan_id === b.p_plan && t.on_date === date)) return false;
      care.feed_ticks.push({ id: randomUUID(), plan_id: b.p_plan, on_date: date, note: b.p_note ?? null, ate_all: b.p_ate_all ?? null, done_by: care.animals[0]?.owner_id ?? null, done_at: new Date().toISOString() });
      return true;
    }
    case "my_barns": return care.profiles?.find((p) => p.kind === "farm") ? [{ barn_id: care.profiles.find((p) => p.kind === "farm").id, name: "Cedar Draw", slug: "cedar-draw-sample", my_role: "owner", acts_for_owner: true, can_see_health: true, can_see_money: true, can_edit: true }] : [];
    case "barn_team": {
      const me = care.animals[0]?.owner_id;
      return [{ member_id: null, user_id: me, display_name: "Sample R.", role: "owner", can_see_health: true, can_see_money: true, can_edit: true, all_horses: true, horse_ids: [], acts_for_owner: true, accepted_at: "2026-01-01T00:00:00Z" },
        { member_id: "44444444-4444-4444-8444-000000000002", user_id: HAND, display_name: "Sample H.", role: "staff", can_see_health: true, can_see_money: false, can_edit: true, all_horses: true, horse_ids: [], acts_for_owner: false, accepted_at: "2026-02-01T00:00:00Z" }];
    }
    case "calendar_range": {
      const from = Date.parse(b.p_from), to = Date.parse(b.p_to);
      const occ = ok(care, "calendar_occurrences");
      const out = [];
      for (const e of ok(care, "calendar_events")) {
        if (e.status === "cancelled" || (b.p_barn && e.barn_id !== b.p_barn) || (b.p_areas && !b.p_areas.includes(e.area_code))) continue;
        const start = Date.parse(e.starts_at), dur = e.ends_at ? Date.parse(e.ends_at) - start : 0;
        for (let d = 0; d < 400; d++) {
          const t0 = start + d * 86_400_000;
          if (t0 >= to) break;
          if (e.repeat_freq === "none" && d > 0) break;
          if (e.repeat_freq === "weekly" && (e.repeat_byday?.length ? !e.repeat_byday.includes(new Date(t0).getUTCDay()) : d % 7 !== 0)) continue;
          if (t0 + dur < from) continue;
          const iso = new Date(t0).toISOString();
          const o = occ.find((x) => x.event_id === e.id && x.occurs_at === iso);
          out.push({ event_id: e.id, occurs_at: iso, ends_at: dur ? new Date(t0 + dur).toISOString() : null, original_at: iso, occurrence_no: d + 1, title: e.title, kind: e.kind, area_code: e.area_code, area_name: e.area_code, animal_id: e.animal_id, animal_name: null,
            barn_id: e.barn_id, status: o?.status ?? (e.repeat_freq === "none" ? e.status : "open"), all_day: e.all_day, repeat_freq: e.repeat_freq, assignees: e.assignees, record_kind: null, notes: e.notes });
        }
      }
      return out.sort((x, y) => x.occurs_at.localeCompare(y.occurs_at));
    }
    case "calendar_complete": {
      const e = ok(care, "calendar_events").find((x) => x.id === b.p_event);
      if (!e) return { __error: "HG_NOT_FOUND: no such calendar item" };
      const status = b.p_action === "done" ? "done" : b.p_action === "skip" ? "skipped" : "open";
      care.calendar_occurrences = ok(care, "calendar_occurrences").filter((x) => !(x.event_id === e.id && x.occurs_at === b.p_occurs_at));
      care.calendar_occurrences.push({ id: randomUUID(), event_id: e.id, occurs_at: b.p_occurs_at, status, note: b.p_note ?? null });
      if (e.repeat_freq === "none") e.status = status;
      return { event_id: e.id, status };
    }
    case "clock_in": {
      const me = care.animals[0]?.owner_id;
      if (ok(care, "time_entries").some((x) => x.user_id === me && !x.clock_out)) return { __error: "HG_ALREADY_IN: you are already clocked in" };
      care.time_entries.push({ id: randomUUID(), barn_id: b.p_barn, user_id: me, clock_in: new Date().toISOString(), clock_out: null, note: b.p_note ?? null, created_at: new Date().toISOString() });
      return randomUUID();
    }
    case "clock_out": {
      const me = care.animals[0]?.owner_id;
      const open = ok(care, "time_entries").find((x) => x.user_id === me && !x.clock_out);
      if (!open) return { __error: "HG_NOT_IN: you are not clocked in" };
      open.clock_out = new Date(Math.max(Date.now(), Date.parse(open.clock_in) + 60_000)).toISOString();
      return Math.round(((Date.parse(open.clock_out) - Date.parse(open.clock_in)) / 3_600_000) * 100) / 100;
    }
    case "barn_message_send": {
      const me = care.animals[0]?.owner_id;
      care.barn_messages.push({ id: randomUUID(), barn_id: b.p_barn, sender_id: me, to_user_id: b.p_to ?? null, animal_id: b.p_animal ?? null, body: b.p_body, created_at: new Date().toISOString() });
      return randomUUID();
    }
    case "care_record_add": {
      const id = randomUUID();
      care.care_records.push({ id, animal_id: b.p_animal, area_code: b.p_area, kind: b.p_kind, occurred_on: b.p_occurred_on, title: b.p_title ?? null, details: b.p_details ?? {}, created_by: care.animals[0]?.owner_id, created_at: new Date().toISOString() });
      return { record_id: id, event_id: null };
    }
    case "my_care_horses": return (care.animals ?? []).map((a) => ({ animal_id: a.id, name: a.name, barn_name: a.barn_name, owner_id: a.owner_id, is_mine: true, barn_id: null, barn_label: null, access: "owner" }));
    case "my_care_horse_cards": return (care.animals ?? []).filter((a) => !b.p_animals || b.p_animals.includes(a.id)).map(cardRow);
    case "inventory_low": return ok(care, "inventory_items").filter((i) => i.days_left != null && i.days_left <= i.reorder_days);
    default: return undefined;
  }
}

/** Fill the generated column (days left) after a write to stock. */
export function afterW2bWrite(table, rows) {
  for (const r of rows) {
    if (table === "checklists") { r.active ??= true; r.days ??= [0, 1, 2, 3, 4, 5, 6]; r.items ??= []; }
    if (table === "feed_items") { r.soaked ??= false; r.starts_on ??= null; r.stops_on ??= null; r.nutrients ??= null; }
    if (table === "calendar_events") { r.repeat_freq ??= "none"; r.repeat_byday ??= null; r.assignees ??= []; r.status ??= "open"; r.ends_at ??= null; }
    if (table === "inventory_items") r.reorder_days ??= 7;
  }
  if (table !== "inventory_items") return;
  for (const r of rows) r.days_left = r.use_per_day > 0 ? Math.round((Number(r.on_hand) / Number(r.use_per_day)) * 10) / 10 : null;
}
