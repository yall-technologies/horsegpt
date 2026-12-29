// A made-up barn from a test file, as the app's own records.
const KIND = { vaccine: "vaccine", coggins: "coggins", deworming: "deworm", farrier: "trim", dental: "float", vet: "vet_visit", medication: "medication", feed: "feed_change", note: "note" };
const AREA = { vaccine: "vaccines", coggins: "travel", deworm: "vaccines", trim: "farrier", float: "dental", feed_change: "feed" };
const SPENT = { hay: "feed", supplies: "equipment", tack: "equipment", repair: "equipment" };
const RIDE = { barrels: "pattern", trail: "trail", lesson: "lesson", conditioning: "workout" };
const YEAR_START = "2025-12-29", YEAR_END = "2027-12-29", FIRST = "1900-01-01", LAST = "9999-12-31";
// The app keeps the moment a goal was met. The sets give no day, so this is made up and no answer is marked by it.
const MET_AT = "T18:00:00Z";
/** The app files a steer as cattle with its sex, a goat as a goat. Any other word is "other" with the word kept. */
const CATTLE = ["steer", "heifer", "cow", "bull"], CALVES = ["calf", "calves"], OWN_KIND = ["goat", "sheep"];
function typeOf(said) {
  const kind = String(said ?? "").trim().toLowerCase();
  if (CATTLE.includes(kind)) return { kind: "cattle", sex: kind };
  if (!kind || kind === "cattle") return { kind: "cattle", sex: null };
  if (CALVES.includes(kind)) return { kind: "cattle", sex: null, notes: "calf" };
  return OWN_KIND.includes(kind) ? { kind, sex: null } : { kind: "other", kind_other: kind, sex: null };
}
const part = (rows) => ({ rows, failed: false, cut: false });
const kindFor = (c) => (c.kind === "farrier" && /shoe|shod|reset/i.test(`${c.title} ${c.findings}`) ? "reset" : KIND[c.kind] ?? "note");
const areaOf = (kind) => AREA[kind] ?? "health";

function due(care) {
  const newest = new Map();
  for (const c of [...care].sort((a, b) => a.date.localeCompare(b.date))) newest.set(`${c.horse} ${c.kind}`, c);
  return [...newest.values()].filter((c) => c.nextDue).map((c) => ({ id: `due-${c.id}`, title: `${c.title} due`, kind: kindFor(c), area: areaOf(kindFor(c)), on: c.nextDue, status: "open", recordKind: kindFor(c), horseIds: [c.horse] }));
}

export function barnOf(set) {
  const calendar = [...set.calendar.map((e) => {
    const kind = KIND[e.kind] ? kindFor({ ...e, findings: "" }) : "item";
    return { id: e.id, title: e.title, kind, area: areaOf(kind), on: e.on, status: e.done ? "done" : "open", recordKind: KIND[e.kind] ? kind : null, horseIds: e.horse ? [e.horse] : [] };
  }), ...due(set.care)];
  const records = {
    horses: part(set.horses.map((h) => ({ ...h, barnName: h.barnName || null, registryRef: null }))),
    parents: Object.fromEntries(set.horses.map((h) => [h.id, { sire: h.sire || null, dam: h.dam || null, failed: false }])),
    care: part(set.care.map((c) => ({ id: c.id, animalId: c.horse, area: areaOf(kindFor(c)), kind: kindFor(c), title: c.title, date: c.date, cost: c.cost ?? null, createdAt: c.date,
      details: { product: c.product || undefined, givenBy: c.givenBy || undefined, findings: c.findings || undefined } })).sort((a, b) => b.date.localeCompare(a.date))),
    calendar: { ...part(calendar.sort((a, b) => a.on.localeCompare(b.on))), start: YEAR_START, end: YEAR_END },
    vitals: Object.fromEntries(set.horses.map((h) => [h.id, part(set.vitals.filter((v) => v.horse === h.id).map((v, i) => ({ id: `${h.id}-${i}`, date: v.date, temp: v.temp_f ?? undefined, pulse: v.pulse ?? undefined, resp: v.resp ?? undefined, weight: v.weight_lb ?? undefined, bcs: v.bcs ?? undefined })).sort((a, b) => b.date.localeCompare(a.date)))])),
    expenses: { ...part(set.expenses.map((e, i) => ({ id: `x${i}`, date: e.date, kind: SPENT[e.kind] ?? e.kind, cents: Math.round(e.amount * 100), vendor: e.vendor || null, notes: e.kind === "hay" ? `hay ${e.notes ?? ""}` : e.notes || null, animalId: e.horse, splits: e.horse ? [{ animalId: e.horse, cents: Math.round(e.amount * 100) }] : [], fromRecord: false, receiptPath: null })).sort((a, b) => b.date.localeCompare(a.date))), start: FIRST, end: LAST },
    rides: { ...part(set.rides.map((r, i) => ({ id: `r${i}`, animal_id: r.horse, kind: RIDE[r.kind] ?? "ride", on_date: r.date, minutes: r.minutes, what: r.kind, how_it_went: null, notes: r.notes || null, created_at: r.date })).sort((a, b) => b.on_date.localeCompare(a.on_date))), start: FIRST, end: LAST },
    goals: part(set.goals.map((g, i) => ({ id: `g${i}`, animal_id: null, kind: "other", title: g.title, target: g.target || null, starts_on: set.today, ends_on: g.endsOn, done_at: g.met ? `${set.today}${MET_AT}` : null, created_at: set.today }))),
    stock: part(set.stock.map((s) => ({ id: `s${s.tag}`, tag: String(s.tag), kind_other: null, use_for: null, born_on: null, color: s.color, weight_lb: null, notes: null, ...typeOf(s.kind), max_runs_per_day: 0, status: "active", status_on: null, for_sale: false, created_at: set.today }))),
    stockUse: { ...part(set.stock.flatMap((s) => (s.uses ?? []).map((u, i) => ({ id: `${s.tag}-${i}`, stock_id: `s${s.tag}`, used_on: u.date, runs: u.runs, what: null, notes: null, created_at: u.date })))), start: YEAR_START, end: LAST },
  };
  const load = {
    calendar: async () => calendar.filter((e) => e.status === "open").map(({ id, title, kind, on, horseIds }) => ({ id, title, kind, on, horseIds })),
    goals: async () => set.goals.filter((g) => !g.met).map((g) => g.title),
    ads: async () => set.ads.map((a) => a.title),
    tags: async () => set.stock.map((s) => String(s.tag)),
    shows: async () => (set.shows ?? []).map((e) => ({ slug: e.slug, name: e.name, on: e.on, place: e.place, classes: e.classes.filter((c) => c.open).map(({ id, name }) => ({ id, name })) })),
  };
  return { records, load };
}
