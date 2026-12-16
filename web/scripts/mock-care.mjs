// Dev-only sample barn for scripts/mock-supabase.mjs: horses, care records, calendar items, reminders and
// helper answers, with a tiny PostgREST-style filter so the care screens can be opened and screenshotted.
// Sample call names and barn (Dash, Rio, Pepper, Tuff, Blue, Lacey; Cedar Draw) are labelled samples.
// ACRES OF DOCSANNA is the registry horse shown as Dash in the design.
//   GET /__care?mode=normal|empty|big|fail   switch the sample data (big: 500 records on Dash; fail: care tables error)
import { randomUUID } from "node:crypto";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = ymd(new Date());
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Local Chicago wall time to UTC (December: UTC-6; good enough for samples).
const at = (day, hm = "12:00") => { const [h, m] = hm.split(":").map(Number); return new Date(Date.parse(`${day}T00:00:00Z`) + ((h + 6) * 60 + m) * 60000).toISOString(); };
const H = {
  dash: "11111111-1111-4111-8111-000000000001", rio: "11111111-1111-4111-8111-000000000002", pepper: "11111111-1111-4111-8111-000000000003",
  tuff: "11111111-1111-4111-8111-000000000004", blue: "11111111-1111-4111-8111-000000000005", lacey: "11111111-1111-4111-8111-000000000006",
  long: "11111111-1111-4111-8111-000000000007",
};

export function careTables(userId, mode = "normal") {
  const t = { animals: [], profiles: [], care_records: [], calendar_items: [], reminders: [], helper_questions: [] };
  t.profiles.push({ id: randomUUID(), owner_id: userId, kind: "farm", name: "Cedar Draw", slug: "cedar-draw-sample", created_at: "2026-01-01T00:00:00Z" });
  if (mode === "empty") return t;
  const horse = (key, name, barn_name, breed, sex, color, foal_year, registry_ref = null) =>
    t.animals.push({ id: H[key], owner_id: userId, name, barn_name, breed, sex, color, foal_year, registry_ref, hidden_at: null, created_at: "2026-01-01T00:00:00Z" });
  horse("dash", "ACRES OF DOCSANNA", "Dash", "Quarter Horse", "gelding", "Sorrel", 2010, "sample");
  horse("rio", "Rio", null, "Quarter Horse", "mare", "Bay", 2016);
  horse("pepper", "Pepper", null, "Quarter Horse", "mare", "Palomino", 2019);
  horse("tuff", "Tuff", null, "Quarter Horse", "gelding", "Bay", 2014);
  horse("blue", "Blue", null, "Quarter Horse", "gelding", "Blue roan", 2012);
  horse("lacey", "Lacey", null, "Paint", "mare", "Sorrel", 2008);
  horse("long", "SIR REGINALD THUNDERBOLT OF THE HIGH PLAINS", "Reggie, the very long-named pony from the back pasture", null, null, null, null);

  const rec = (animal, area, kind, title, date, details = {}, cost = null) => {
    const id = randomUUID();
    t.care_records.push({ id, animal_id: animal ? H[animal] : null, area, kind, title, date, details, cost, created_by: userId, created_at: `${date}T18:00:00Z` });
    return id;
  };
  const item = (animal, area, kind, title, day, hm = null, extra = {}) => {
    const id = randomUUID();
    t.calendar_items.push({ id, barn_id: null, animal_id: animal ? H[animal] : null, area, kind, title, notes: null, starts_at: at(day, hm ?? "12:00"), all_day: !hm,
      repeat_rule: null, series_end: null, source_kind: null, source_id: null, status: "open", visibility: "barn", created_by: userId, created_at: "2026-01-01T00:00:00Z", ...extra });
    return id;
  };
  const y = TODAY.slice(0, 4);
  rec("dash", "vaccines", "vaccine", "West Nile", `${y}-04-06`, { product: "West Nile", lot: "WN2231", givenBy: "Cross Timbers Vet Clinic" });
  rec("dash", "vaccines", "vaccine", "EEE/WEE and tetanus", `${y}-04-06`, { product: "EEE/WEE and tetanus", givenBy: "Cross Timbers Vet Clinic" });
  rec("dash", "vaccines", "vaccine", "Rabies", `${y}-03-20`, { product: "Rabies", givenBy: "Cross Timbers Vet Clinic" });
  rec("dash", "vaccines", "vaccine", "Flu/rhino", `${y}-10-12`, { product: "Flu/rhino" });
  const cog = rec("dash", "travel", "coggins", "Coggins test", addDays(TODAY, -354), { result: "Negative", givenBy: "Cross Timbers Vet Clinic" });
  const fec = rec("dash", "vaccines", "fecal_count", "Fecal egg count", addDays(TODAY, -44), { result: "150 eggs per gram" });
  rec("dash", "farrier", "reset", "Reset", addDays(TODAY, -42), { givenBy: "Sample Farrier Co.", findings: "Fronts reset, pads on left front." }, 140);
  rec("dash", "dental", "float", "Teeth floated", `${Number(y) - 1}-09-10`, { givenBy: "Cross Timbers Vet Clinic", findings: "Small sharp point upper left." });
  rec("dash", "health", "vet_visit", "Yearly exam", `${y}-04-06`, { givenBy: "Cross Timbers Vet Clinic", findings: "Healthy. Body score 5." }, 85);
  rec("dash", "feed", "feed_plan", "Morning feed", `${y}-11-01`, { product: "Coastal hay and ration balancer", amount: "2 flakes, 1 lb" });
  rec("dash", "documents", "document", "Registration papers", `${y}-02-01`, { findings: "Transferred into owner's name.", fileName: "papers.pdf" });
  rec("rio", "health", "medication", "Bute", addDays(TODAY, -2), { product: "Bute", dose: "1 g morning and evening", until: addDays(TODAY, 3) });
  rec("blue", "feed", "feed_change", "New hay", addDays(TODAY, -2), { product: "Bermuda hay", until: addDays(TODAY, 7) });
  rec(null, "money", "note", "Feed store bill", addDays(TODAY, -5), { findings: "December hay and grain." }, 412.5);
  if (mode === "big") for (let i = 0; i < 500; i++) rec("dash", "health", "vitals", "Temperature check", addDays(TODAY, -i * 3), { result: `${(99.5 + (i % 7) / 10).toFixed(1)} °F` });

  item("rio", "health", "medication", "Medication, morning dose", TODAY, "07:00", { repeat_rule: "FREQ=DAILY;INTERVAL=1;COUNT=4" });
  item("dash", "farrier", "reset", "Farrier: reset", TODAY, "14:00", { repeat_rule: "FREQ=WEEKLY;INTERVAL=6" });
  item("blue", "feed", "feed_change", "New hay, day 3 of 10", TODAY, "17:00");
  item("pepper", "entries", "entry_close", "Entries close: Jan 9 race", addDays(TODAY, 1), "18:00");
  item("tuff", "money", "invoice", "December board overdue", addDays(TODAY, 2));
  item(null, "vaccines", "fecal_count", "Fecal egg counts", addDays(TODAY, 3), null, { source_kind: "care_record", source_id: fec });
  item("pepper", "training", "ride", "Pattern work", addDays(TODAY, 4), "09:00");
  item("tuff", "vaccines", "vaccine", "West Nile booster due", addDays(TODAY, 5));
  item(null, "clients", "owner_update", "Owner update with photos", addDays(TODAY, 6));
  item("rio", "health", "vet_visit", "Vet recheck", addDays(TODAY, 7), "10:30");
  item(null, "feed", "reorder", "Reorder hay", addDays(TODAY, 8));
  item("dash", "travel", "coggins", "Coggins expires", addDays(TODAY, 11), null, { source_kind: "care_record", source_id: cog });
  item("dash", "health", "therapy", "Chiropractor visit", addDays(TODAY, 14), "13:00");
  item(null, "documents", "renewal", "NBHA membership renews", addDays(TODAY, 16));
  item(null, "money", "invoice", "Board invoices go out", addDays(TODAY, 17));
  item("lacey", "vaccines", "deworm", "Deworming due", addDays(TODAY, -3));
  item("lacey", "breeding", "foaling", "Foaling due date", addDays(TODAY, 60));
  item(null, "barn", "upkeep", "Fence and water check", addDays(TODAY, -4), null, { repeat_rule: "FREQ=WEEKLY;INTERVAL=1" });
  item("dash", "vaccines", "vaccine", "West Nile vaccine due", `${Number(y) + 1}-04-06`);
  item("dash", "vaccines", "vaccine", "EEE/WEE and tetanus vaccine due", `${Number(y) + 1}-04-06`);
  item("dash", "vaccines", "vaccine", "Rabies vaccine due", `${Number(y) + 1}-03-20`);
  item("dash", "vaccines", "vaccine", "Flu/rhino vaccine due", `${Number(y) + 1}-04-12`);
  return t;
}

// --- a tiny PostgREST filter ------------------------------------------------------------------------
function test(row, col, expr) {
  const v = row[col];
  const neg = expr.startsWith("not.");
  const e = neg ? expr.slice(4) : expr;
  const [op, ...rest] = e.split(".");
  const arg = decodeURIComponent(rest.join("."));
  let ok;
  switch (op) {
    case "eq": ok = String(v) === arg; break;
    case "neq": ok = String(v) !== arg; break;
    case "gte": ok = v != null && String(v) >= arg; break;
    case "gt": ok = v != null && String(v) > arg; break;
    case "lte": ok = v != null && String(v) <= arg; break;
    case "lt": ok = v != null && String(v) < arg; break;
    case "is": ok = arg === "null" ? v == null : String(v) === arg; break;
    case "in": ok = arg.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, "")).includes(String(v)); break;
    default: ok = true;
  }
  return neg ? !ok : ok;
}

export function query(rows, params) {
  let out = rows.filter((r) => [...params.entries()].every(([k, v]) => ["select", "order", "limit", "offset", "columns", "on_conflict"].includes(k) || test(r, k, v)));
  const order = params.get("order");
  if (order) {
    const keys = order.split(",").map((s) => s.split("."));
    out = [...out].sort((a, b) => {
      for (const [k, dir] of keys) {
        const x = a[k] ?? "", y = b[k] ?? "";
        if (x < y) return dir === "desc" ? 1 : -1;
        if (x > y) return dir === "desc" ? -1 : 1;
      }
      return 0;
    });
  }
  const limit = Number(params.get("limit"));
  return limit ? out.slice(0, limit) : out;
}
