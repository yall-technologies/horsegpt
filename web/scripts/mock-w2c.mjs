// Dev/test stand-in for the barn-care backend pieces wave 2 group c uses (never used in production):
// vitals and weight (care_records), medicine plans and doses (medication_plan_create, calendar_range, calendar_complete),
// outbreak alerts, expenses with splits, money_report and care_report. Sample data only (Sample Pepper, Sample Tuff).
//   Off until the first GET /__w2c?mode=normal|empty|fail|missing&admin=0|1 (admin: the member is an admin); each call resets the sample data
// Hooked into scripts/mock-supabase.mjs with one line. Rows follow the real column names of 20261216130000_horsegpt_barn_care.sql.
import { randomUUID } from "node:crypto";
import { query } from "./mock-care.mjs";
import { cardRow } from "./mock-horse-card.mjs";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = ymd(new Date());
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const PEPPER = "11111111-1111-4111-8111-000000000003", TUFF = "11111111-1111-4111-8111-000000000004";
const TABLES = ["animals", "care_records", "medication_plans", "calendar_events", "expenses", "expense_splits", "outbreak_alerts"];
const RPCS = ["my_care_horses", "my_care_horse_cards", "care_record_add", "medication_plan_create", "calendar_range", "calendar_complete", "money_report", "outbreak_alerts_near", "care_report"];

function seed(userId, mode) {
  const t = Object.fromEntries(TABLES.map((k) => [k, []]));
  t.animals.push(
    { id: PEPPER, owner_id: userId, name: "Sample Pepper", barn_name: null, breed: "Quarter Horse", sex: "mare", color: "Palomino", foal_year: 2019, registry_ref: null, hidden_at: null, created_at: "2026-01-01T00:00:00Z" },
    { id: TUFF, owner_id: userId, name: "Sample Tuff", barn_name: null, breed: "Quarter Horse", sex: "gelding", color: "Bay", foal_year: 2014, registry_ref: null, hidden_at: null, created_at: "2026-01-01T00:00:00Z" });
  if (mode === "empty") return t;
  const reading = (animal, daysAgo, details) => t.care_records.push({ id: randomUUID(), animal_id: animal, area_code: "health", kind: "measurement", occurred_on: addDays(TODAY, -daysAgo), title: "Vitals and weight",
    details: { vitals: true, ...details }, created_by: userId, created_at: `${addDays(TODAY, -daysAgo)}T18:00:00Z` });
  [[84, 1085, 5], [56, 1098, 5.5], [28, 1112, 6], [14, 1126, 6.5], [3, 1131, 6.5]].forEach(([d, w, b]) => reading(PEPPER, d, { weight_lb: w, bcs: b }));
  [[60, 99.8, 34, 11], [30, 100.1, 36, 12], [10, 100.6, 38, 12], [2, 101.2, 44, 16]].forEach(([d, tf, p, r]) => reading(PEPPER, d, { temp_f: tf, pulse: p, resp: r }));
  reading(TUFF, 20, { weight_lb: 1190, bcs: 5 });
  t.care_records.push({ id: randomUUID(), animal_id: PEPPER, area_code: "vaccines", kind: "vaccine", occurred_on: addDays(TODAY, -40), title: "West Nile", details: { product: "West Nile", lot: "WN2231", givenBy: "Sample Vet Clinic" }, created_by: userId, created_at: `${addDays(TODAY, -40)}T18:00:00Z` });
  const exp = (animal, kind, cents, daysAgo, vendor, notes = null, splits = []) => {
    const id = randomUUID();
    t.expenses.push({ id, created_by: userId, barn_id: null, animal_id: animal, kind, amount_cents: cents, spent_on: addDays(TODAY, -daysAgo), vendor, notes, care_record_id: null, created_at: `${addDays(TODAY, -daysAgo)}T15:00:00Z` });
    for (const [a, c] of splits) t.expense_splits.push({ expense_id: id, animal_id: a, amount_cents: c });
  };
  exp(null, "feed", 41250, 6, "Sample Feed Store", "Hay and grain");
  exp(PEPPER, "farrier", 14000, 21, "Sample Farrier Co.");
  exp(null, "vet", 24100, 33, "Sample Vet Clinic", "Spring shots", [[PEPPER, 12050], [TUFF, 12050]]);
  exp(TUFF, "dental", 18000, 62, "Sample Vet Clinic");
  const al = (disease, state, county, daysAgo, title, source, slug) => t.outbreak_alerts.push({ id: randomUUID(), disease, state, county, reported_on: addDays(TODAY, -daysAgo), title, source_name: source, source_url: `https://example.test/alerts/${slug}`, added_by: userId, created_at: new Date().toISOString() });
  al("Strangles", "TX", "Sample", 4, "Strangles confirmed in one horse at a boarding barn", "Sample State Animal Health Office", "strangles-1");
  al("EHV-1", "TX", null, 19, "Neurologic EHV-1 case after an event, barn quarantined", "Sample State Veterinarian", "ehv-1");
  al("West Nile virus", "TX", "Example", 41, "West Nile virus confirmed in an unvaccinated horse", "Sample State Animal Health Office", "wnv-1");
  al("Strangles", "OK", "Sample", 8, "Strangles reported at a show barn", "Sample State Veterinarian", "ok-strangles");
  return t;
}

const parseEvery = (e) => e.every_hours * 3_600_000;

export function w2cMock(userId) {
  let t = seed(userId, "normal");
  let mode = "normal", admin = false, on = false; // off until GET /__w2c, so other groups' sample screens are untouched
  const doseState = new Map(); // `${event_id}|${original_at}` -> status
  const bigInt = (n) => Number(n);

  function occurrences(ev, from, to) {
    const out = [];
    for (let i = 0; i < ev.repeat_count; i++) {
      const at = new Date(Date.parse(ev.starts_at) + i * ev.every_ms);
      if (at >= new Date(from) && at < new Date(to)) out.push({ at: at.toISOString(), no: i + 1 });
    }
    return out;
  }

  function rpc(name, b) {
    switch (name) {
      case "my_care_horses": return t.animals.map((a) => ({ animal_id: a.id }));
      case "my_care_horse_cards": return t.animals.filter((a) => !b.p_animals || b.p_animals.includes(a.id)).map(cardRow);
      case "care_record_add": {
        const id = randomUUID();
        t.care_records.push({ id, animal_id: b.p_animal, area_code: b.p_area, kind: b.p_kind, occurred_on: b.p_occurred_on, title: b.p_title, details: b.p_details ?? {}, created_by: userId, created_at: new Date().toISOString() });
        return { record_id: id, event_id: null, duplicate: false };
      }
      case "medication_plan_create": {
        if (b.p_doses < 1 || b.p_doses > 1000) return { __error: "HG_DOSES: give between 1 and 1000 doses" };
        const plan = randomUUID(), ev = randomUUID();
        const every_ms = b.p_every_hours * 3_600_000;
        t.medication_plans.push({ id: plan, animal_id: b.p_animal, drug: b.p_drug.trim(), dose: b.p_dose, dose_unit: b.p_dose_unit, route: b.p_route, every_hours: b.p_every_hours, dose_count: b.p_doses,
          starts_at: b.p_starts_at, ends_on: new Date(Date.parse(b.p_starts_at) + every_ms * (b.p_doses - 1)).toISOString().slice(0, 10), prescribed_by: null, calendar_event_id: ev, notes: b.p_notes, created_by: userId, created_at: new Date().toISOString() });
        t.calendar_events.push({ id: ev, animal_id: b.p_animal, area_code: "health", kind: "medication", title: b.p_drug.trim(), starts_at: b.p_starts_at, repeat_count: b.p_doses, every_ms, record_kind: "medication_dose", created_at: new Date().toISOString() });
        return { plan_id: plan, event_id: ev };
      }
      case "calendar_range": {
        const rows = [];
        for (const ev of t.calendar_events) {
          if (b.p_animals && !b.p_animals.includes(ev.animal_id)) continue;
          for (const o of occurrences(ev, b.p_from, b.p_to)) {
            rows.push({ event_id: ev.id, occurs_at: o.at, ends_at: null, original_at: o.at, occurrence_no: o.no, title: ev.title, kind: ev.kind, area_code: "health", area_name: "Health", area_icon: "health", area_color: "#B4412F",
              animal_id: ev.animal_id, animal_name: null, barn_id: null, status: doseState.get(`${ev.id}|${o.at}`) ?? "open", all_day: false, repeat_freq: "hourly", assignees: [], record_kind: ev.record_kind, notes: null });
          }
        }
        return rows;
      }
      case "calendar_complete": {
        const ev = t.calendar_events.find((e) => e.id === b.p_event);
        if (!ev) return { __error: "HG_NOT_FOUND: no such calendar item" };
        const at = new Date(b.p_occurs_at ?? ev.starts_at).toISOString();
        if (!occurrences(ev, new Date(Date.parse(at) - 1000), new Date(Date.parse(at) + 1000)).length) return { __error: "HG_NO_SUCH_DATE: this item does not fall on that date" };
        const status = b.p_action === "done" ? "done" : b.p_action === "skip" ? "skipped" : "open";
        doseState.set(`${ev.id}|${at}`, status);
        if (b.p_action === "done") t.care_records.push({ id: randomUUID(), animal_id: ev.animal_id, area_code: "health", kind: "medication_dose", occurred_on: TODAY, title: ev.title, details: { from_calendar: true, scheduled_for: at }, created_by: userId, created_at: new Date().toISOString() });
        return { event_id: ev.id, occurs_at: at, status };
      }
      case "money_report": {
        const rows = new Map();
        for (const e of t.expenses.filter((x) => x.spent_on >= (b.p_from ?? "0000") && x.spent_on <= (b.p_to ?? "9999"))) {
          const sp = t.expense_splits.filter((s) => s.expense_id === e.id);
          for (const [a, c] of sp.length ? sp.map((s) => [s.animal_id, bigInt(s.amount_cents)]) : [[e.animal_id, bigInt(e.amount_cents)]]) {
            const k = `${a}|${e.kind}`;
            const r = rows.get(k) ?? { animal_id: a, animal_name: a ? (t.animals.find((x) => x.id === a)?.barn_name || t.animals.find((x) => x.id === a)?.name) ?? null : null, kind: e.kind, expense_cents: 0, income_cents: 0 };
            r.expense_cents += c; rows.set(k, r);
          }
        }
        return [...rows.values()].sort((x, y) => String(x.animal_name ?? "").localeCompare(String(y.animal_name ?? "")) || x.kind.localeCompare(y.kind));
      }
      case "outbreak_alerts_near": {
        const from = addDays(TODAY, -Math.max(1, Math.min(b.p_days ?? 60, 730)));
        return t.outbreak_alerts.filter((a) => a.state === String(b.p_state).toUpperCase() && a.reported_on >= from).sort((x, y) => y.reported_on.localeCompare(x.reported_on));
      }
      case "care_report": {
        const AREA = { health: "Health and vet records", vaccines: "Vaccines and deworming" };
        const KIND = { measurement: "Measurement", vaccine: "Vaccine", medication_dose: "Medication dose" };
        return t.care_records.filter((r) => r.animal_id === b.p_animal && r.occurred_on >= (b.p_from ?? "0000") && r.occurred_on <= (b.p_to ?? "9999"))
          .sort((x, y) => y.occurred_on.localeCompare(x.occurred_on))
          .map((r) => ({ occurred_on: r.occurred_on, area_name: AREA[r.area_code] ?? r.area_code, kind_name: KIND[r.kind] ?? r.kind, title: r.title, details: r.details, provider_name: r.details?.givenBy ?? null, next_due_on: null, expires_on: null, file_paths: [] }));
      }
    }
    return undefined;
  }

  const route = function route(req, res, url, body, send) {
    if (url.pathname === "/__w2c") {
      on = true;
      mode = url.searchParams.get("mode") ?? "normal";
      admin = url.searchParams.get("admin") === "1";
      t = seed(userId, mode === "fail" || mode === "missing" ? "normal" : mode);
      doseState.clear();
      return send(res, 200, { mode, admin }), true;
    }
    if (!on) return false;
    if (url.pathname === "/rest/v1/admins" && admin) return send(res, 200, String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? { user_id: userId } : [{ user_id: userId }]), true;
    const rpcName = url.pathname.startsWith("/rest/v1/rpc/") ? url.pathname.slice("/rest/v1/rpc/".length) : null;
    const table = url.pathname.startsWith("/rest/v1/") && !rpcName ? url.pathname.slice("/rest/v1/".length) : null;
    const mine = (rpcName && RPCS.includes(rpcName)) || (table && TABLES.includes(table));
    if (!mine) return false;
    const horses = table === "animals" || rpcName === "my_care_horses" || rpcName === "my_care_horse_cards";
    if (mode === "missing" && !horses) {
      return send(res, 404, table ? { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` } : { code: "PGRST202", message: `Could not find the function horsegpt.${rpcName}` }), true;
    }
    if (mode === "fail" && !horses) return send(res, 500, { code: "XX000", message: "sample failure" }), true;
    if (rpcName) {
      const out = rpc(rpcName, body);
      if (out && typeof out === "object" && "__error" in out) return send(res, 400, { message: out.__error }), true;
      return send(res, 200, out ?? null), true;
    }
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    const reply = (code, rows) => send(res, code, single ? rows[0] ?? null : rows);
    if (req.method === "GET") {
      let rows = query(t[table], url.searchParams);
      if (table === "expenses") rows = rows.map((e) => ({ ...e, expense_splits: t.expense_splits.filter((s) => s.expense_id === e.id).map(({ animal_id, amount_cents }) => ({ animal_id, amount_cents })) }));
      return reply(200, rows), true;
    }
    if (req.method === "POST") {
      const now = new Date().toISOString();
      const added = (Array.isArray(body) ? body : [body]).map((r) => ({ ...(table === "expense_splits" ? {} : { id: randomUUID() }), created_at: now, created_by: userId, ...r }));
      if (table === "outbreak_alerts" && !admin) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" }), true;
      if (table === "outbreak_alerts" && added.some((a) => t.outbreak_alerts.some((x) => x.source_url === a.source_url))) return send(res, 409, { code: "23505", message: "duplicate key value" }), true;
      t[table].push(...added);
      return reply(201, added), true;
    }
    if (req.method === "PATCH") { const hit = query(t[table], url.searchParams); hit.forEach((r) => Object.assign(r, body)); return reply(200, hit), true; }
    if (req.method === "DELETE") {
      if (table === "outbreak_alerts" && !admin) return send(res, 204), true;
      const hit = new Set(query(t[table], url.searchParams));
      t[table] = t[table].filter((r) => !hit.has(r));
      if (table === "expenses") t.expense_splits = t.expense_splits.filter((s) => t.expenses.some((e) => e.id === s.expense_id));
      return send(res, 204), true;
    }
    return false;
  };
  // Another group's sample screens take over the shared tables (animals, calendar_range, my_care_horses): this one goes quiet again.
  route.off = () => { on = false; };
  return route;
}
