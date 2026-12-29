// The real actions, propose(), confirmAction() and cancelAction() on a made-up barn. The database is a stand-in that keeps
// every write it is asked for, so a test can see what was saved and when.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { client, step, world } from "./server-code.mjs";

const STAND_INS = {
  "@core/supabase/server": "export const supabaseServer = async () => globalThis.__world.db; export const getMe = async () => ({ userId: globalThis.__world.userId });",
  "next/server": "export const after = () => {}; export const NextResponse = Response;",
  "next/navigation": "export const redirect = () => { throw new Error('redirect'); }; export const notFound = redirect;",
  "next/image": "export default null;",
  "next/link": "export default null;",
  "@core/supabase/service": "export const supabaseService = () => globalThis.__world.db;",
  "next/headers": "export const cookies = async () => ({ get: () => undefined }); export const headers = async () => new Headers();",
};
const DB = new URL("../../../src/core/data/db.ts", import.meta.url).href;
registerHooks({
  resolve: (name, context, next) => (name === "@core/data/db" ? { url: DB, shortCircuit: true } : name in STAND_INS ? { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true }
    : next(name, context)),
  // Screens come along with the files the actions use, and plain Node can't read them. No action calls one, so each is an empty stand-in.
  load: (url, context, next) => {
    if (!url.endsWith(".tsx")) return next(url, context);
    const names = [...readFileSync(new URL(url), "utf8").matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => `export const ${m[1]} = null;`);
    return { format: "module", source: [...names, "export default null;"].join("\n"), shortCircuit: true };
  },
});

export const ME = "99999999-9999-4999-8999-999999999999";
export const HORSE = "11111111-1111-4111-8111-111111111111";
export const SHOW = "22222222-2222-4222-8222-222222222222";
export const CLASS = "33333333-3333-4333-8333-333333333333";
const COMET = "44444444-4444-4444-8444-444444444444", ITEM = "55555555-5555-4555-8555-555555555555", NEW = "66666666-6666-4666-8666-666666666666";
export const TODAY = "2026-12-29";
const NOON = "T18:00:00+00:00";

const TABLES = {
  animals: [{ id: HORSE, name: "Dusty", barn_name: null, breed: "Quarter Horse", sex: "gelding", color: "bay", foal_year: 2015, registry_ref: null, owner_id: ME }],
  calendar_events: [{ id: ITEM, title: "Farrier", kind: "trim", starts_at: `2027-01-08${NOON}`, all_day: true, tz: "America/Chicago", status: "open", animal_id: HORSE, area_code: "health", repeat_freq: "none", repeat_interval: 1 }],
  rider_goals: [{ id: ITEM, title: "Run a 1D", kind: "other", done_at: null }],
  listings: [{ id: ITEM, title: "Used roping saddle", kind: "tack", status: "active" }],
  stock_animals: [{ id: ITEM, tag: "14", kind: "cattle", status: "active" }],
  events: [{ id: SHOW, slug: "bluebonnet-winter", name: "Bluebonnet Winter Series", starts_on: "2027-01-16", status: "published" }],
  classes: [{ id: CLASS, name: "Open 4D", status: "open", entry_fee_cents: 5000, office_fee_cents: 0 }],
};
/** Functions of the database that only read. Any other call counts as a write, so a new one can't slip past. */
const READS = {
  my_care_horses: () => [{ animal_id: HORSE }],
  calendar_stamp: () => null, calendar_range: ({ p_from, p_to }) => TABLES.calendar_events.filter((e) => Date.parse(e.starts_at) >= Date.parse(p_from) && Date.parse(e.starts_at) < Date.parse(p_to)).map((e) => ({ ...e, event_id: e.id, occurs_at: e.starts_at, original_at: e.starts_at })),
  animal_identifiers: () => [],
  can_edit_animal: () => true, can_manage_animal: () => true,
  settings_get: () => null, my_event_total: () => null, event_draw_list: () => [], live_class_board: () => null,
};
/** The database's own rule (agent_actions_guard): where a card may go from each status. */
const NEXT = { pending: ["done", "cancelled", "failed"], done: ["undone"] };
const CHANGES = ["insert", "update", "upsert", "delete"];
/** What the database client answers when the connection drops: an error, not a throw. */
export const LOST = { message: "TypeError: fetch failed", details: "", hint: "", code: "" };
/** A column the made-up row leaves out always fits. */
const fits = (steps) => (row) => steps.every(([name, field, value]) => (["eq", "is"].includes(name) && field in row ? row[field] === value : true));

/** Starts a clean barn. `cards` are the activity log's rows; `writes` is everything else that was changed, in order,
 *  and `rows` what each held. `onWrite` can answer a write with an error, or throw. `onCard` can lose a card change: "before" it lands, or "after".
 *  `settings` is what Admin has set. */
export function barn({ age = "18_plus", used = 0, onWrite = () => null, onCard = () => null, settings = {} } = {}) {
  const cards = [], writes = [], rows = [];
  const one = (steps, rows) => (step(steps, "single") || step(steps, "maybeSingle") ? rows[0] ?? null : rows);
  const card = (steps) => {
    const added = step(steps, "insert")?.[0], change = step(steps, "update")?.[0];
    if (added) cards.push({ id: `77777777-7777-4777-8777-${String(cards.length + 1).padStart(12, "0")}`, created_at: new Date().toISOString(), decided_at: null, result: null, error: null, ...added });
    const hits = added ? cards.slice(-1) : cards.filter(fits(steps));
    const lost = change && onCard(change);
    if (lost === "before") return { data: null, error: LOST };
    if (change?.status && hits.some((r) => r.status !== change.status && !NEXT[r.status]?.includes(change.status))) return { data: null, error: { code: "22023", message: "HG_AGENT_STATUS" } };
    if (change) for (const row of hits) Object.assign(row, change);
    if (lost) return { data: null, error: LOST };
    return { data: one(steps, hits.map((r) => ({ ...r }))), error: null };
  };
  world.userId = ME;
  const ask = client(async (steps) => {
    const [how, name] = steps[0];
    if (name === "agent_actions") return card(steps);
    if (name === "agent_context") return { data: [{ age_group: age, daily_limit: 50, used_today: used }], error: null };
    if (how === "rpc") {
      if (name in READS) return { data: READS[name](steps[0][2]), error: null };
      writes.push(name);
      rows.push(steps[0][2]);
      const error = await onWrite(name);
      if (error) return { data: null, error };
      return { data: name === "care_record_add" ? { record_id: NEW } : NEW, error: null };
    }
    const did = CHANGES.find((c) => step(steps, c));
    if (did) {
      writes.push(`${name}:${did}`);
      rows.push(step(steps, did)[0]);
      const error = await onWrite(name);
      if (error) return { data: null, error };
      return { data: one(steps, [{ id: NEW }]), error: null };
    }
    if (name === "system_settings") return { data: one(steps, Object.entries(settings).map(([key, value]) => ({ key, value })).filter(fits(steps))), error: null };
    // A horse is looked up by name only to follow someone else's.
    if (step(steps, "ilike")) return { data: [{ id: COMET, name: "Comet", barn_name: null }], error: null };
    return { data: one(steps, (TABLES[name] ?? []).filter(fits(steps))), error: null };
  });
  world.db = { ...ask, auth: { getClaims: async () => ({ data: { claims: { sub: ME } } }), getUser: async () => ({ data: { user: { id: ME } } }) } };
  return { cards, writes, rows };
}
