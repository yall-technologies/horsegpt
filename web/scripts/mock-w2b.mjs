// Dev/test stand-in for the barn care screens (wave 2, group b): checklists, stalls and pastures, feed board, stock, tack.
// Rows live in the `care` tables of scripts/mock-supabase.mjs (so GET /__care?mode=... resets them too); this file makes
// the sample rows and answers the database functions the screens call.
//   GET /__w2b?missing=1   the barn care tables answer "not there yet"
//   GET /__w2b?empty=1     remove the sample barn care rows
import { randomUUID } from "node:crypto";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = ymd(new Date());
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const H = { dash: "11111111-1111-4111-8111-000000000001", rio: "11111111-1111-4111-8111-000000000002", pepper: "11111111-1111-4111-8111-000000000003", tuff: "11111111-1111-4111-8111-000000000004", blue: "11111111-1111-4111-8111-000000000005" };
export const W2B_TABLES = ["checklists", "checklist_ticks", "barn_places", "place_assignments", "turnout_groups", "feed_plans", "feed_items", "feed_ticks", "inventory_items", "equipment", "barn_horses"];

export function w2bTables(userId, mode = "normal", barnId = null) {
  const t = Object.fromEntries(W2B_TABLES.map((k) => [k, []]));
  if (mode === "empty") return t;
  const now = new Date().toISOString();
  const cl = (name, time, labels) => {
    const id = randomUUID();
    t.checklists.push({ id, created_by: userId, barn_id: barnId, name, time_of_day: time, days: [0, 1, 2, 3, 4, 5, 6], active: true, created_at: now, updated_at: now,
      items: labels.map((label) => ({ key: label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), label })) });
    return id;
  };
  const morning = cl("Morning rounds", "morning", ["Check every horse over", "Fresh water in every trough", "Morning feed", "Turn out", "Pick stalls"]);
  cl("Evening rounds", "evening", ["Bring horses in", "Evening feed", "Check blankets", "Lock up tack room"]);
  for (const k of ["check-every-horse-over", "fresh-water-in-every-trough"]) t.checklist_ticks.push({ id: randomUUID(), checklist_id: morning, item_key: k, on_date: TODAY, done_by: userId, done_at: now, something_different: false });

  const place = (kind, name, capacity = null, notes = null) => { const id = randomUUID(); t.barn_places.push({ id, barn_id: barnId, kind, name, capacity, notes, created_by: userId, created_at: now }); return id; };
  const s1 = place("stall", "Stall 1", 1), s2 = place("stall", "Stall 2", 1), s3 = place("stall", "Stall 3", 1);
  const north = place("pasture", "North pasture", 4, "Shade trees and a pond. Check the gate latch.");
  place("arena", "Indoor arena");
  const stay = (place_id, animal, startsOn, endsOn = null) => t.place_assignments.push({ id: randomUUID(), place_id, barn_id: barnId, animal_id: H[animal], starts_on: startsOn, ends_on: endsOn, created_by: userId, created_at: now });
  stay(s1, "dash", addDays(TODAY, -90)); stay(s2, "rio", addDays(TODAY, -40)); stay(north, "pepper", addDays(TODAY, -10));
  stay(s3, "pepper", addDays(TODAY, -70), addDays(TODAY, -10)); stay(north, "pepper", addDays(TODAY, -120), addDays(TODAY, -71));
  t.turnout_groups.push({ id: randomUUID(), barn_id: barnId, name: "Geldings, morning", place_id: north, days: [1, 2, 3, 4, 5], out_at: "08:00:00", in_at: "15:30:00", animal_ids: [H.dash, H.tuff, H.blue], notes: "Dash first, he is slow to settle.", created_by: userId, created_at: now });

  const plan = (animal, time, items) => {
    const id = randomUUID();
    t.feed_plans.push({ id, animal_id: H[animal], feeding_time: time, notes: null, created_by: userId, created_at: now, updated_at: now });
    for (const [kind, product, amount, unit, soaked] of items) t.feed_items.push({ id: randomUUID(), plan_id: id, kind, product, amount, unit, soaked: !!soaked, notes: null, created_by: userId, created_at: now });
    return id;
  };
  const dm = plan("dash", "morning", [["hay", "Coastal hay", 2, "flakes"], ["grain", "Ration balancer", 1, "lb"]]);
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
      care.checklist_ticks.push({ id: randomUUID(), checklist_id: c.id, item_key: b.p_item_key, on_date: date, note: b.p_note ?? null, something_different: !!b.p_something_different, done_by: null, done_at: new Date().toISOString() });
      return true;
    }
    case "checklist_all_done": {
      const c = ok(care, "checklists").find((x) => x.id === b.p_checklist);
      if (!c) return { __error: "HG_NOT_FOUND: no such checklist" };
      const date = b.p_date ?? TODAY;
      let n = 0;
      for (const i of c.items) if (!care.checklist_ticks.some((t) => t.checklist_id === c.id && t.item_key === i.key && t.on_date === date)) {
        care.checklist_ticks.push({ id: randomUUID(), checklist_id: c.id, item_key: i.key, on_date: date, note: b.p_note ?? null, something_different: !!b.p_something_different, done_by: null, done_at: new Date().toISOString() }); n++;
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
          items: ok(care, "feed_items").filter((i) => i.plan_id === p.id).map((i) => ({ kind: i.kind, product: i.product, amount: i.amount, unit: i.unit, soaked: i.soaked })),
          ticked: !!tk, ate_all: tk?.ate_all ?? null, note: tk?.note ?? null };
      }).filter((r) => care.animals.some((a) => a.id === r.animal_id)).sort((x, y) => order[x.feeding_time] - order[y.feeding_time] || x.name.localeCompare(y.name));
    }
    case "feed_tick": {
      const date = b.p_date ?? TODAY;
      if (!ok(care, "feed_plans").some((p) => p.id === b.p_plan)) return { __error: "HG_NOT_FOUND: no such feed plan" };
      if (care.feed_ticks.some((t) => t.plan_id === b.p_plan && t.on_date === date)) return false;
      care.feed_ticks.push({ id: randomUUID(), plan_id: b.p_plan, on_date: date, note: b.p_note ?? null, ate_all: b.p_ate_all ?? null, done_by: null, done_at: new Date().toISOString() });
      return true;
    }
    case "my_care_horses": return (care.animals ?? []).map((a) => ({ animal_id: a.id, name: a.name, barn_name: a.barn_name, owner_id: a.owner_id, is_mine: true, barn_id: null, barn_label: null, access: "owner" }));
    case "inventory_low": return ok(care, "inventory_items").filter((i) => i.days_left != null && i.days_left <= i.reorder_days);
    default: return undefined;
  }
}

/** Fill the generated column (days left) after a write to stock. */
export function afterW2bWrite(table, rows) {
  for (const r of rows) {
    if (table === "checklists") { r.active ??= true; r.days ??= [0, 1, 2, 3, 4, 5, 6]; r.items ??= []; }
    if (table === "feed_items") r.soaked ??= false;
    if (table === "inventory_items") r.reorder_days ??= 7;
  }
  if (table !== "inventory_items") return;
  for (const r of rows) r.days_left = r.use_per_day > 0 ? Math.round((Number(r.on_hand) / Number(r.use_per_day)) * 10) / 10 : null;
}
