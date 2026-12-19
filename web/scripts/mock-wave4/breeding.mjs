// Wave 4 test stand-in: breeding and foaling (HorseGPT APP side).
//   supabase(req, url, body): tables breedings, stallion_details, planned_crosses, calendar_events (breeding items),
//     care_records (area_code=eq.breeding reads), client_contracts (kind=eq.breeding), animals (my stallion and new foals),
//     rpc care_record_add (p_area 'breeding') and stallion_booking_request.
//   registry(name, body): 5-generation sample pedigrees for the planner (used once mock-services.mjs asks wave 4 first).
// Modes: GET http://localhost:4011/__w4breeding?mode=normal|empty|fail|missing  (&reset=1 puts the sample back)
// Sample mares are the care samples (Lacey, Rio, Pepper). Stallions are real registry names (public facts); no people.
import { randomUUID } from "node:crypto";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = () => ymd(new Date());
const add = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const USER = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-0000000000aa";
const H = { rio: "11111111-1111-4111-8111-000000000002", pepper: "11111111-1111-4111-8111-000000000003", lacey: "11111111-1111-4111-8111-000000000006" };
const STALLION = "11111111-1111-4111-8111-0000000000b1";
export const BREEDING_IDS = {
  lacey: "b0000000-0000-4000-8000-000000000001", rio: "b0000000-0000-4000-8000-000000000002", pepper: "b0000000-0000-4000-8000-000000000003",
  foaled: "b0000000-0000-4000-8000-000000000004", outside: "b0000000-0000-4000-8000-000000000005",
};

let mode = "normal";
let t = seed();

function seed() {
  const today = TODAY();
  const y = Number(today.slice(0, 4));
  const now = new Date().toISOString();
  const s = { breedings: [], care_records: [], calendar_events: [], planned_crosses: [], client_contracts: [], stallion_details: [], animals: [] };
  if (mode === "empty") return s;
  const b = (row) => s.breedings.push({
    mare_animal_id: null, mare_registry_id: null, mare_name: null, stallion_animal_id: null, stallion_registry_id: null, stallion_name: null,
    method: null, bred_dates: [], status: "booked", checked_on: null, due_on: null, foaled_on: null, foal_animal_id: null, foal_sex: null, foal_color: null,
    notes: null, created_by: USER, created_at: now, updated_at: now, recipient_name: null, recipient_animal_id: null, contract_id: null, fee_cents: null, fee_paid_cents: null, ...row,
  });
  const rec = (animal, kind, on, title, details = {}, next = null) => s.care_records.push({
    id: randomUUID(), animal_id: animal, area_code: "breeding", kind, occurred_on: on, title, details, next_due_on: next, created_by: USER, created_at: `${on}T18:00:00Z`,
  });
  const laceyBred = add(today, -318);
  b({ id: BREEDING_IDS.lacey, season_year: Number(laceyBred.slice(0, 4)), mare_animal_id: H.lacey, mare_name: "Lacey", stallion_name: "SAMPLE LONE CREEK", stallion_registry_id: "sample-sample-lone-creek",
    method: "fresh_cooled", bred_dates: [add(laceyBred, -2), laceyBred], status: "in_foal", checked_on: add(laceyBred, 61), due_on: null, fee_cents: 250000, fee_paid_cents: 125000,
    contract_id: "c1000000-0000-4000-8000-000000000001", notes: "Shipped cooled from the stallion station. Two doses." });
  rec(H.lacey, "breeding", laceyBred, "Bred to SAMPLE LONE CREEK", { breeding_id: BREEDING_IDS.lacey, method: "fresh_cooled" });
  rec(H.lacey, "semen_order", add(laceyBred, -4), "Semen ordered", { breeding_id: BREEDING_IDS.lacey, doses: 2, carrier: "FedEx Priority Overnight" });
  rec(H.lacey, "semen_shipment", add(laceyBred, -2), "Semen arrived", { breeding_id: BREEDING_IDS.lacey, motility_pct: 62, concentration_m_per_ml: 48, volume_ml: 25, arrival_temp_f: 41, quality: "ok" });
  rec(H.lacey, "ultrasound", add(laceyBred, 15), "Day 15 ultrasound: in foal", { breeding_id: BREEDING_IDS.lacey, result: "in_foal", day: 15, vet: "Cross Timbers Vet Clinic", findings: "Single vesicle, no twins." });
  rec(H.lacey, "pregnancy_check", add(laceyBred, 29), "Day 29 pregnancy check: in foal", { breeding_id: BREEDING_IDS.lacey, result: "in_foal", day: 29, findings: "Heartbeat seen." });
  rec(H.lacey, "pregnancy_check", add(laceyBred, 61), "Day 61 pregnancy check: in foal", { breeding_id: BREEDING_IDS.lacey, result: "in_foal", day: 61 });
  rec(H.lacey, "stallion_booking", add(laceyBred, -10), "Stud fee payment", { breeding_id: BREEDING_IDS.lacey, payment_cents: 125000, paid_by: "Check" });

  const rioBred = add(today, -13);
  b({ id: BREEDING_IDS.rio, season_year: y, mare_animal_id: H.rio, mare_name: "Rio", stallion_name: "SAMPLE KEEN DRIFTER", stallion_registry_id: "sample-sample-keen-drifter",
    method: "frozen", bred_dates: [rioBred], status: "bred", fee_cents: 300000, fee_paid_cents: 300000 });
  rec(H.rio, "heat_cycle", add(rioBred, -2), "Heat cycle", { follicle_mm: 38, findings: "Teased in strong." }, add(rioBred, 19));
  rec(H.rio, "heat_cycle", add(rioBred, -23), "Heat cycle", { follicle_mm: 35 });
  rec(H.rio, "breeding", rioBred, "Bred to SAMPLE KEEN DRIFTER", { breeding_id: BREEDING_IDS.rio, method: "frozen" });

  b({ id: BREEDING_IDS.pepper, season_year: y + 1, mare_animal_id: H.pepper, mare_name: "Pepper", stallion_animal_id: STALLION, stallion_name: "Streak", method: "live_cover", status: "booked" });

  const foaledOn = add(today, -96);
  b({ id: BREEDING_IDS.foaled, season_year: Number(foaledOn.slice(0, 4)) - 1, mare_animal_id: H.lacey, mare_name: "Lacey", stallion_name: "SAMPLE HIGH GROVE", method: "live_cover",
    bred_dates: [add(foaledOn, -342)], status: "foaled", checked_on: add(foaledOn, -300), foaled_on: foaledOn, foal_sex: "filly", foal_color: "Bay" });
  rec(H.lacey, "foaling", foaledOn, "Foaled: filly, bay", { breeding_id: BREEDING_IDS.foaled, sex: "filly", color: "Bay" });
  rec(H.lacey, "foal_check", add(foaledOn, 1), "IgG test", { breeding_id: BREEDING_IDS.foaled, milestone: "igg", igg_mg_dl: 960 });
  rec(H.lacey, "foal_check", add(foaledOn, 1), "Weight and height", { breeding_id: BREEDING_IDS.foaled, milestone: "growth", weight_lb: 118 });
  rec(H.lacey, "foal_check", add(foaledOn, 30), "Weight and height", { breeding_id: BREEDING_IDS.foaled, milestone: "growth", weight_lb: 205 });
  rec(H.lacey, "foal_check", add(foaledOn, 61), "Weight and height", { breeding_id: BREEDING_IDS.foaled, milestone: "growth", weight_lb: 268, height_hands: 12.1 });
  rec(H.lacey, "foal_check", add(foaledOn, 92), "Weight and height", { breeding_id: BREEDING_IDS.foaled, milestone: "growth", weight_lb: 330 });

  // Stallion side: an outside mare booked to my stallion.
  b({ id: BREEDING_IDS.outside, season_year: y, mare_name: "SAMPLE DASHING DOLL", stallion_animal_id: STALLION, stallion_name: "Streak", method: "fresh_cooled",
    bred_dates: [add(today, -40)], status: "in_foal", created_by: OTHER, fee_cents: 150000, fee_paid_cents: 150000 });
  rec(STALLION, "collection", add(today, -41), "Collection", { side: "stallion", motility_pct: 70, concentration_m_per_ml: 210, volume_ml: 45, doses: 4 });
  rec(STALLION, "semen_shipment", add(today, -41), "Shipped to SAMPLE DASHING DOLL", { side: "stallion", breeding_id: BREEDING_IDS.outside, to: "SAMPLE DASHING DOLL", carrier: "FedEx", doses: 2, motility_pct: 68 });

  s.animals.push({ id: STALLION, owner_id: USER, name: "SAMPLE STREAKIN DASH", barn_name: "Streak", sex: "stallion", color: "Bay", breed: "Quarter Horse", foal_year: 2015, registry_ref: null, hidden_at: null });
  s.stallion_details.push({ animal_id: STALLION, fee_cents: 150000, fee_year: y + 1, fee_note: "Includes first-year chute fee", station_name: "Cedar Draw (sample)",
    methods: ["live_cover", "fresh_cooled"], season: "Feb 15 to Jul 1", incentives: ["Royal Crown", "Pink Buckle"], accepting_bookings: true });
  s.client_contracts.push({ id: "c1000000-0000-4000-8000-000000000001", title: "2026 breeding contract: Lacey", status: "signed", animal_id: H.lacey, kind: "breeding", created_at: now });
  s.planned_crosses.push({ id: randomUUID(), owner_id: USER, mare_animal_id: null, mare_registry_id: "5447175", stallion_animal_id: null, stallion_registry_id: "39616",
    label: "SAMPLE BRISK ARROW × SAMPLE DUSTY ECHO", note: null, created_at: now });
  return s;
}

const unq = (v) => v.replace(/^"|"$/g, "");
function test(row, key, expr) {
  const val = row[key];
  const [op, ...rest] = expr.split(".");
  const arg = rest.join(".");
  switch (op) {
    case "eq": return String(val) === unq(arg);
    case "neq": return String(val) !== unq(arg);
    case "gte": return String(val) >= unq(arg);
    case "lte": return String(val) <= unq(arg);
    case "is": return arg === "null" ? val == null : String(val) === arg;
    case "in": return arg.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(val));
    default: return true;
  }
}
function query(rows, params) {
  let out = rows.filter((r) => [...params.entries()].every(([k, v]) => ["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k) || test(r, k, v)));
  const order = params.get("order");
  if (order) {
    const keys = order.split(",").map((o) => o.split("."));
    out = [...out].sort((a, b) => {
      for (const [col, dir] of keys) { const c = String(a[col] ?? "").localeCompare(String(b[col] ?? "")); if (c) return dir === "desc" ? -c : c; }
      return 0;
    });
  }
  const limit = Number(params.get("limit") ?? 0);
  return limit ? out.slice(0, limit) : out;
}

const send = (code, body) => ({ code, body });
const FAIL = send(500, { code: "XX000", message: "sample failure" });
const MISSING = (what) => send(404, { code: "PGRST205", message: `Could not find the table horsegpt.${what} in the schema cache` });

function table(req, url, body, name, extra = {}) {
  if (mode === "fail") return FAIL;
  if (mode === "missing" && name === "breedings") return MISSING(name);
  const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  const rows = t[name];
  if (req.method === "GET") { const r = query(rows, url.searchParams); return send(200, single ? r[0] ?? null : r); }
  if (req.method === "POST") {
    const now = new Date().toISOString();
    const upsert = String(req.headers.prefer ?? "").includes("merge-duplicates");
    const added = [];
    for (const r of Array.isArray(body) ? body : [body]) {
      if (upsert && name === "stallion_details") {
        const hit = rows.find((x) => x.animal_id === r.animal_id);
        if (hit) { Object.assign(hit, r); added.push(hit); continue; }
      }
      const row = { id: randomUUID(), created_at: now, ...extra, ...r };
      rows.push(row); added.push(row);
    }
    return send(201, single ? added[0] : added);
  }
  if (req.method === "PATCH") {
    const hit = query(rows, url.searchParams);
    hit.forEach((r) => Object.assign(r, body, { updated_at: new Date().toISOString() }));
    return send(200, single ? hit[0] ?? null : hit);
  }
  if (req.method === "DELETE") {
    const hit = new Set(query(rows, url.searchParams));
    t[name] = rows.filter((r) => !hit.has(r));
    return send(204, undefined);
  }
  return undefined;
}

export function supabase(req, url, body) {
  const p = url.pathname;
  if (p === "/__w4breeding") {
    mode = url.searchParams.get("mode") ?? mode;
    if (url.searchParams.get("reset") === "1" || url.searchParams.has("mode")) t = seed();
    return send(200, { mode, ids: BREEDING_IDS });
  }
  if (p === "/rest/v1/breedings") return table(req, url, body, "breedings", { created_by: USER, status: "booked", bred_dates: [] });
  if (p === "/rest/v1/stallion_details") return table(req, url, body, "stallion_details");
  if (p === "/rest/v1/planned_crosses") return table(req, url, body, "planned_crosses", { owner_id: USER });
  if (p === "/rest/v1/client_contracts" && url.searchParams.get("kind") === "eq.breeding") return table(req, url, body, "client_contracts");
  if (p === "/rest/v1/care_records" && req.method === "GET" && url.searchParams.get("area_code") === "eq.breeding") return table(req, url, body, "care_records");
  if (p === "/rest/v1/calendar_events" && (url.searchParams.get("source_table") === "eq.breedings" || body?.area_code === "breeding")) return table(req, url, body, "calendar_events", { status: "open", created_by: USER });
  // My stallion (the care samples have none) and foals added from a foaling.
  if (p === "/rest/v1/animals" && req.method === "GET" && (url.searchParams.get("sex") === "eq.stallion" || t.animals.some((a) => url.searchParams.get("id") === `eq.${a.id}`))) {
    if (mode === "fail") return FAIL;
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    const r = query(t.animals, url.searchParams);
    return send(200, single ? r[0] ?? null : r);
  }
  if (p === "/rest/v1/animals" && req.method === "POST" && body && !Array.isArray(body) && "sire" in body && "dam" in body) {
    const row = { id: randomUUID(), owner_id: USER, hidden_at: null, registry_ref: null, barn_name: null, ...body };
    t.animals.push(row);
    return send(201, String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? row : [row]);
  }
  if (p === "/rest/v1/rpc/care_record_add" && body?.p_area === "breeding") {
    if (mode === "fail") return FAIL;
    const id = randomUUID();
    t.care_records.push({ id, animal_id: body.p_animal, area_code: "breeding", kind: body.p_kind, occurred_on: body.p_occurred_on ?? TODAY(), title: body.p_title ?? null,
      details: body.p_details ?? {}, next_due_on: body.p_next_due_on ?? null, created_by: USER, created_at: new Date().toISOString() });
    let ev = null;
    if (body.p_next_due_on) {
      ev = randomUUID();
      t.calendar_events.push({ id: ev, animal_id: body.p_animal, area_code: "breeding", kind: "due", title: `${body.p_title ?? body.p_kind} due`, starts_at: `${body.p_next_due_on}T06:00:00Z`,
        all_day: true, status: "open", source_table: "care_records", source_id: id, created_by: USER });
    }
    return send(200, { record_id: id, event_id: ev, duplicate: false });
  }
  if (p === "/rest/v1/rpc/stallion_booking_request") {
    if (mode === "fail") return FAIL;
    if (mode === "missing") return send(404, { code: "PGRST202", message: "Could not find the function horsegpt.stallion_booking_request" });
    const id = randomUUID();
    const now = new Date().toISOString();
    t.breedings.push({ id, season_year: body.p_season_year, mare_animal_id: body.p_mare_animal ?? null, mare_registry_id: body.p_mare_registry_id ?? null, mare_name: body.p_mare_name ?? null,
      stallion_animal_id: body.p_stallion, stallion_registry_id: null, stallion_name: "SAMPLE HIGH GROVE", method: body.p_method ?? null, bred_dates: [], status: "booked", checked_on: null,
      due_on: null, foaled_on: null, foal_animal_id: null, foal_sex: null, foal_color: null, notes: body.p_note ?? null, created_by: USER, created_at: now, updated_at: now });
    return send(200, id);
  }
  return undefined;
}

// ---------- Registry side: sample pedigrees with shared lines (for the planner) ----------
const PEDS = {
  // Sample mare by a Sample Iron Blaze son, out of a Sample Keen Drifter mare.
  "w4b-mare": { name: "SAMPLE FAME AND DASH", ped: { S: "SAMPLE IRON BLAZE", D: "SAMPLE FIRST LADY", SS: "SAMPLE KEEN DRIFTER", SD: "SAMPLE KEEN GROVE", DS: "SAMPLE KEEN DRIFTER", DD: "SAMPLE LADY BUG",
    SSS: "SAMPLE HIGH BLAZE", SSD: "SAMPLE LONE DRIFTER", SDS: "SAMPLE HIGH GROVE", SDD: "SAMPLE DASH MARE", DSS: "SAMPLE HIGH BLAZE", DSD: "SAMPLE LONE DRIFTER", DDS: "SAMPLE QUIET GROVE", DDD: "SAMPLE BUG",
    SSSS: "SAMPLE DUSTY GROVE", SSSD: "SAMPLE FROSTY DRIFTER", DSSS: "SAMPLE DUSTY GROVE", DSSD: "SAMPLE FROSTY DRIFTER", SSSSS: "SAMPLE OPAL HOLLOW", DSSSS: "SAMPLE OPAL HOLLOW" } },
  "w4b-stallion": { name: "SAMPLE FAMOUS STREAK", ped: { S: "SAMPLE LONE CREEK", D: "SAMPLE DASH QUEEN", SS: "SAMPLE HIGH GROVE", SD: "SAMPLE FAMOUS LADY", DS: "SAMPLE IRON BLAZE", DD: "SAMPLE QUEEN",
    SSS: "SAMPLE IRON ARROW", SSD: "SAMPLE KEEN GROVE", DSS: "SAMPLE KEEN DRIFTER", DSD: "SAMPLE FAME MARE", SSSS: "SAMPLE JADE ARROW", DSSS: "SAMPLE HIGH BLAZE", DSSD: "SAMPLE LONE DRIFTER", DSSSS: "SAMPLE DUSTY GROVE" } },
};
export function registry(name, body) {
  if (name === "horsegpt_horse_search" && /sample (fame|famous)/i.test(body.p_q ?? "")) {
    return send(200, Object.entries(PEDS).filter(([, v]) => v.name.toLowerCase().includes(String(body.p_q).toLowerCase().replace(/\s+/g, " ").trim()))
      .map(([id, v]) => ({ horse_id: id, name: v.name, breed: "QUARTER HORSE", sex: id.endsWith("mare") ? "MARE" : "STALLION", color: "BAY", foaled: "2018", reg_no: null, source_url: null })));
  }
  if (name === "horsegpt_horse_pedigree" && PEDS[body.p_horse_id]) {
    return send(200, Object.entries(PEDS[body.p_horse_id].ped).map(([path, ancestor_name]) => ({ gen: String(path.length), path, ancestor_name, ancestor_breed: "QUARTER HORSE", ancestor_color: null, ancestor_foaled: null, ancestor_sex: null })));
  }
  return undefined;
}
