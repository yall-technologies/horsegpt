// Dev-only stand-in for Supabase, so the signed-in screens can be opened and screenshotted on a machine
// with no Supabase running. Never used in production or CI. Sample data only (no real people).
//
//   node scripts/mock-supabase.mjs            # listens on :4011
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4011 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock npm run start
//   then set the cookie from GET http://localhost:4011/__cookie (name + value) in the browser.
//
// It answers only the real backend's names (supabase/migrations, listed in scripts/mock-schema.json): tables and views
// through the table engine in mock-real.mjs, functions through the sample handlers below or an empty answer of the
// right kind. Any other name gets PostgREST's "not found" (PGRST202 / PGRST205), like the real backend. Sample answers
// from functions are checked against the function's columns, so a handler can't drift from the backend.
// For E2E tests against a real database use scripts/local-stack.mjs instead.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { w5Route } from "./mock-w5/index.mjs";
import { wave4Supabase } from "./mock-wave4/index.mjs";
import { readFileSync } from "node:fs";
import { SCHEMA, hasFunction, hasTable, rows, setRows, store, tableRequest, emptyAnswer, calendarRange } from "./mock-real.mjs";
import { rpcR2, seedR2 } from "./mock-data-r2.mjs";
import { careTables } from "./mock-care.mjs";
import { controlR5, seedR5, r5Fails } from "./mock-data-r5.mjs";
import { r6Mode, r6Gate, rpcR6 } from "./mock-data-r6.mjs";
import { handleR7 } from "./mock-data-r7.mjs";
import { r8Route, seedR8 } from "./mock-data-r8.mjs";
import { buildProposal } from "../lib/extract/core.ts";
import { exampleContext, exampleExtractions } from "../lib/extract/example.ts";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 4011);
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "sample.rider@example.test" };
const ME = USER.id;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.mock`;
const SESSION = { access_token: TOKEN, refresh_token: "mock-refresh", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user: USER };

// Plans page: GET /__plan?mode=free|plus|seat|fail switches what my_plan returns (default: function missing = Free).
let planMode = null;
const PLAN_ROWS = [
  ["free", "Free", "Try HorseGPT with a few questions a day.", 0, 0, false, 3, false, false, 10],
  ["starter", "Starter", "For riders who ask a question most days.", 800, 8000, false, 30, false, false, 20],
  ["plus", "Plus", "For riders, owners and breeders who use HorseGPT every day.", 2000, 20000, false, 100, false, true, 30],
  ["pro", "Pro", "For trainers and busy barns.", 10000, 100000, false, 300, false, false, 40],
  ["max", "Max", "For the heaviest users (fair use).", 20000, 200000, false, 600, true, false, 50],
  ["business", "Business", "For farms and businesses with a team.", 2500, 25000, true, 100, false, false, 60],
].map(([slug, name, tagline, price_cents, yearly_price_cents, per_seat, daily_cap, fair_use, recommended, sort]) =>
  ({ slug, name, tagline, price_cents, yearly_price_cents, per_seat, price_note: per_seat ? "Per seat" : null, daily_cap, fair_use, recommended, active: true, sort }));
function myPlan() {
  if (planMode === "plus" || planMode === "seat") {
    const seat = planMode === "seat";
    return [{ plan_slug: seat ? "business" : "plus", plan_name: seat ? "Business" : "Plus", source: seat ? "seat" : "subscription", status: "active",
      billing_interval: "month", daily_cap: 100, questions_used_today: 2, questions_left_today: 98, current_period_end: "2027-01-16T00:00:00Z",
      cancel_at: null, cancel_at_period_end: false, seats: seat ? 5 : 1 }];
  }
  return [{ plan_slug: "free", plan_name: "Free", source: "free", status: "active", billing_interval: null, daily_cap: 3, questions_used_today: 0,
    questions_left_today: 3, current_period_end: null, cancel_at: null, cancel_at_period_end: false, seats: null }];
}
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------- chats (chat_* functions)
const chats = new Map();
function addChat(title, hoursAgo, msgs = []) {
  const id = randomUUID();
  chats.set(id, { id, title, updated_at: ago(hoursAgo), created_at: ago(hoursAgo), msgs: msgs.map((m) => ({ id: randomUUID(), citations: [], actions: [], created_at: ago(hoursAgo), ...m })) });
  return id;
}
const COLIC = `Early colic signs are often small changes in behavior. Watch for these:

- **Pawing, looking at the flank, or kicking at the belly** [1]
- **Lying down more than usual or rolling**, especially getting up and down again and again [1][2]
- **Fewer or no manure piles**, and a quiet gut when you put your ear to the flank [2]
- **Not finishing feed**, sweating, or a pulse over about 44 beats a minute at rest [3]

If you see any of these, take away feed, check the pulse and gut sounds, and **call your vet now**. A vet has the final word, and early calls save horses.

<<follow-ups>> How do I check gut sounds? | What is a normal heart rate for a horse? | Should I walk a horse with colic?`;
addChat("Early signs of colic", 2, [
  { role: "user", content: "What are the early signs of colic?" },
  { role: "assistant", content: COLIC, citations: [
    { id: 1, label: "Colic: signs and first steps", href: "https://aaep.org/resource/colic" },
    { id: 2, label: "Understanding equine colic", href: "https://thehorse.com/topics/colic" },
    { id: 3, label: "Taking your horse's vital signs", href: "https://extension.umn.edu/horse-health/vital-signs" },
  ] },
]);
addChat("Feeding a senior gelding", 30);
addChat("NBHA 4D rules", 60);
addChat("Hoof abscess or bruise?", 90);
addChat("Trailer tire pressure for a 3-horse", 24 * 12);
addChat("Breakaway roping entry fees", 24 * 20);
addChat("Pole bending pattern drills", 24 * 45);

// ---------------------------------------------------------------- the sample store
// Adds rows to a table, replacing rows with the same key (id, or user_id for accounts).
function merge(table, list) {
  const key = table === "accounts" ? "user_id" : "id";
  const ids = new Set(list.map((r) => r[key]));
  setRows(table, [...rows(table).filter((r) => !ids.has(r[key])), ...list]);
}
let careMode = "normal";
function seedCare() {
  const t = careTables(ME, careMode === "fail" ? "normal" : careMode);
  for (const name of ["care_records", "calendar_events", "expenses", "event_reminders", "care_helper_asks"]) setRows(name, t[name]);
  merge("animals", t.animals);
  merge("profiles", t.profiles);
}

// Smart uploads, results and events, from the worked example (BRAZILLIONAIRE's paper and his dam's Equistat report).
const RECORD = "11111111-1111-4111-8111-111111111111";
const WINTER = "44444444-4444-4444-8444-444444444444";
const REGISTRY = "12121212-1212-4121-8121-121212121212";
function seedResults() {
  const ex = JSON.parse(readFileSync(new URL("../tests/fixtures/extracted-example.json", import.meta.url), "utf8"));
  const extractions = exampleExtractions(ex);
  const ctx = exampleContext(ex);
  const p = buildProposal(extractions, ctx);
  merge("animals", [{ id: RECORD, owner_id: ME, name: "BRAZILLIONAIRE", species: "horse", breed: "Quarter Horse", registry_ref: "6013271", visibility: "members", created_at: ago(1) }]);
  setRows("data_sources", [{ id: REGISTRY, name: "Registry data", kind: "registry", released: true, ai_allowed: true, killed: false, created_at: ago(900) }]);
  const batch = "22222222-2222-4222-8222-000000000000";
  setRows("uploads", [
    ...p.files.map((f, n) => ({ id: `22222222-2222-4222-8222-00000000000${n}`, owner_id: ME, file_path: `${ME}/uploads/${f.name}`, file_name: f.name, mime_type: f.name.endsWith(".pdf") ? "application/pdf" : "image/heic",
      size_bytes: 1_000_000, source: "app", batch_id: batch, title: null, kind_detected: n ? "results_report" : "registration_paper", animal_id: RECORD, visibility: "private",
      status: "saved", saved_at: ago(1), created_at: ago(1) })),
    { id: "33333333-3333-4333-8333-333333333333", owner_id: ME, file_path: `${ME}/uploads/${p.files[0].name}`, file_name: p.files[0].name, mime_type: "image/heic", size_bytes: 1_000_000,
      source: "app", batch_id: "33333333-3333-4333-8333-000000000000", kind_detected: "registration_paper", visibility: "private", status: "needs_review", created_at: ago(0.5) },
  ]);
  const ev = (id, name, starts_on, ends_on, city, state, o = {}) => ({ id, owner_id: null, name, starts_on, ends_on, city, state, status: "published", show_public: true, data_source_id: REGISTRY, created_at: ago(900), ...o });
  const events = [
    ev("e1000000-0000-4000-8000-000000000001", "The BROTY 2026", "2026-07-15", "2026-07-19", "Fort Worth", "TX"),
    ev("e1000000-0000-4000-8000-000000000002", "Xtreme Mini Million Grand Prix", "2026-02-19", "2026-02-22", "Stephenville", "TX"),
    ev("e1000000-0000-4000-8000-000000000003", "Diamond Classic 2024", "2024-04-15", "2024-04-15", "Abilene", "TX"),
    ev("e1000000-0000-4000-8000-000000000004", "Xtreme Las Vegas Fall Classic", "2023-10-31", "2023-10-31", "Las Vegas", "NV"),
    ev(WINTER, "Sample: Winter Series barrel race", day(9), day(10), "Sample town", "TX", { data_source_id: null, entries_close_at: `${day(3)}T23:00:00Z` }),
    ev("e1000000-0000-4000-8000-000000000006", "Sample: weekend jackpot", day(0), day(1), "Sample town", "TX", { data_source_id: null }),
    ev("e1000000-0000-4000-8000-000000000007", "Sample: spring futurity", day(60), day(63), "Sample town", "OK", { data_source_id: null, entries_close_at: `${day(40)}T23:00:00Z` }),
  ];
  const byName = new Map(events.map((e) => [e.name, e.id]));
  for (const r of ctx.results) if (r.event && !byName.has(r.event)) {
    const id = randomUUID();
    events.push(ev(id, r.event, r.date, r.date, r.place_name ?? null, null));
    byName.set(r.event, id);
  }
  merge("events", events);
  merge("results", ctx.results.map((r) => ({ id: /^[0-9a-f-]{36}$/.test(r.id) ? r.id : randomUUID(), event_id: byName.get(r.event) ?? null, data_source_id: REGISTRY, horse_name: r.horse_name,
    animal_id: r.horse_name === "BRAZILLIONAIRE" ? RECORD : null, rider_name: r.rider ?? null, division: r.division ?? null, place: r.place ?? null,
    money_cents: r.money == null ? null : Math.round(r.money * 100), time_text: r.time ?? null, status: "official", created_at: ago(900) })));
  // Runs from the Equistat report, saved as the member's own (they stay private until matched).
  merge("app_runs", p.reportResults.map((r) => ({ id: randomUUID(), owner_id: ME, animal_id: RECORD, horse_name: "HEAVENS SAKES", rider_name: r.rider ?? null, event_name: r.event,
    class_name: r.className ?? null, division: r.division ?? null, run_on: r.date ?? null, place: r.place ?? null, money_cents: r.money == null ? null : Math.round(r.money * 100),
    source: "upload", upload_id: "22222222-2222-4222-8222-000000000001", verification: "unverified", visibility: "private", created_at: ago(1) })));
  setRows("entries", [{ id: "45454545-4545-4545-8545-454545454545", event_id: WINTER, animal_id: RECORD, horse_name: "BRAZILLIONAIRE", rider_name: "Sample Rider", status: "entered", fee_cents: 12_500, created_at: ago(24) }]);
}

function seedAll() {
  for (const k of Object.keys(store)) delete store[k];
  const r2 = seedR2();
  setRows("profiles", r2.profiles);
  setRows("animals", r2.animals);
  setRows("accounts", [{ user_id: ME, first_name: "Sample", last_name: "Rider", member_no: 1024, status: "active", setup_done_at: ago(100), city: "Weatherford", residence_state: "TX",
    roles: ["rider", "farm", "breeder"], photo_path: null, created_at: ago(1000) }]);
  const r5 = seedR5();
  merge("accounts", r5.accounts.filter((a) => a.user_id !== ME));
  merge("profiles", r5.profiles);
  for (const t of ["horse_links", "animal_ties", "animal_transfers", "org_members"]) setRows(t, r5[t]);
  seedCare();
  seedResults();
  seedR8();
  r6Mode("normal");
}
seedAll();
const seeded = structuredClone(store); // /__reset puts this back, so screen runs don't leak into each other
let fresh = false;
let noBucket = false; // screens of the "storage not switched on yet" state

// ---------------------------------------------------------------- functions
const shortName = (a) => (a ? `${a.first_name} ${String(a.last_name ?? "").slice(0, 1)}.`.trim() : null);
const card = (a) => ({ user_id: a.user_id, member_no: a.member_no, display_name: shortName(a), roles: a.roles ?? [], city: a.city ?? null, residence_state: a.residence_state ?? null, photo_path: a.photo_path ?? null });
const horseRow = (a, role) => ({ id: a.id, name: a.name, barn_name: a.barn_name ?? null, unnamed: false, species: a.species ?? "horse", breed: a.breed ?? null, sex: a.sex ?? null, color: a.color ?? null,
  foal_year: a.foal_year ?? null, jobs: a.jobs ?? null, sale_status: a.sale_status ?? null, lives_at_text: a.lives_at_text ?? null, lives_at_profile_id: a.lives_at_profile_id ?? null,
  photo_path: a.photo_path ?? null, registry_ref: a.registry_ref ?? null, visibility: a.visibility ?? "members", my_role: role, in_foal: false });

function rpc(name, body) {
  const list = () => [...chats.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map(({ id, title, updated_at, created_at }) => ({ id, title, updated_at, created_at, pinned: false, archived: false, project_id: null, mine: true }));
  switch (name) {
    case "chat_list": return list();
    case "chat_messages": return chats.get(body.p_conversation)?.msgs ?? [];
    case "chat_quota": return "ok";
    case "chat_new": return addChat(body.p_title || "New chat", 0);
    case "chat_add_message": {
      const c = chats.get(body.p_conversation);
      if (!c) return { __error: "Chat not found" };
      c.msgs.push({ id: randomUUID(), role: body.p_role, content: body.p_content, citations: body.p_citations ?? [], actions: body.p_actions ?? [], created_at: new Date().toISOString() });
      c.updated_at = new Date().toISOString();
      return randomUUID();
    }
    case "chat_rename": { const c = chats.get(body.p_conversation); if (c) c.title = body.p_title; return null; }
    case "chat_delete": chats.delete(body.p_conversation); return null;
    case "invite_open": return body.p_code === "sampleInviteCode" ? "ok" : "unknown";
    // People and pages, from the tables.
    case "member_lookup": return rows("accounts").find((a) => a.member_no === Number(body.p_member_no))?.user_id ?? null;
    case "member_card": { const a = rows("accounts").find((x) => x.user_id === body.p_user); return a ? [card(a)] : []; }
    case "member_search": { const q = String(body.p_q ?? "").toLowerCase().replace(/^#/, "");
      return rows("accounts").filter((a) => a.user_id !== ME && (`${a.first_name} ${a.last_name}`.toLowerCase().includes(q) || String(a.member_no) === q)).slice(0, body.p_limit ?? 20).map(card); }
    case "page_search": { const q = String(body.p_q ?? "").toLowerCase();
      return rows("profiles").filter((p) => p.name.toLowerCase().includes(q) && (!body.p_kinds || body.p_kinds.includes(p.kind))).slice(0, body.p_limit ?? 20)
        .map((p) => ({ id: p.id, kind: p.kind, slug: p.slug, name: p.name, city: p.city ?? null, state: p.state ?? null, photo_path: p.photo_path ?? null, claim_status: p.claim_status ?? "claimed", verified: Boolean(p.verified_at), disambiguation: p.disambiguation ?? null })); }
    case "team_list": {
      const page = rows("profiles").find((p) => p.id === body.p_profile);
      const owner = page && rows("accounts").find((a) => a.user_id === page.owner_id);
      const team = rows("org_members").filter((m) => m.profile_id === body.p_profile).map((m) => { const a = rows("accounts").find((x) => x.user_id === m.user_id);
        return { user_id: m.user_id, member_no: a?.member_no ?? null, display_name: shortName(a), role: m.role, status: m.status, created_at: m.created_at }; });
      return [...(owner ? [{ user_id: owner.user_id, member_no: owner.member_no, display_name: shortName(owner), role: "owner", status: "active", created_at: page.created_at }] : []), ...team];
    }
    case "profile_horses": return [
      ...rows("animal_ties").filter((t) => t.party_profile_id === body.p_profile && t.status === "active" && (!body.p_roles || body.p_roles.includes(t.role)))
        .map((t) => ({ animal_id: t.animal_id, name: rows("animals").find((a) => a.id === t.animal_id)?.name ?? null, role: t.role, start_date: t.start_date, end_date: t.end_date })),
      ...rows("animals").filter((a) => a.farm_id === body.p_profile).map((a) => ({ animal_id: a.id, name: a.name, role: "lives_at", start_date: null, end_date: null })),
    ];
    // Horses, care and calendar.
    case "my_horses": return rows("animals").filter((a) => a.owner_id === ME && !a.hidden_at).map((a) => horseRow(a, "owner"))
      .concat(rows("animal_ties").filter((t) => t.party_user_id === ME && t.status === "active" && t.role !== "owner").flatMap((t) => { const a = rows("animals").find((x) => x.id === t.animal_id); return a ? [horseRow(a, t.role)] : []; }));
    case "my_care_horses": return rows("animals").filter((a) => a.owner_id === ME && !a.hidden_at)
      .map((a) => ({ animal_id: a.id, name: a.name, barn_name: a.barn_name ?? null, owner_id: a.owner_id, is_mine: true, barn_id: null, barn_label: null, access: "manage" }));
    case "care_record_add": {
      const id = randomUUID();
      rows("care_records").push({ id, animal_id: body.p_animal, area_code: body.p_area, kind: body.p_kind, title: body.p_title ?? null, occurred_on: body.p_occurred_on ?? day(0),
        next_due_on: body.p_next_due_on ?? null, details: body.p_details ?? {}, created_by: ME, created_at: new Date().toISOString() });
      return { record_id: id, calendar_event_id: null };
    }
    case "calendar_range": return calendarRange(body);
    case "calendar_complete": { const e = rows("calendar_events").find((x) => x.id === body.p_event); if (e && !e.repeat_freq) Object.assign(e, { status: "done", done_at: new Date().toISOString(), done_by: ME }); return { ok: true }; }
    // Uploads and results.
    case "my_uploads": return rows("uploads").filter((u) => u.owner_id === ME && (!body.p_status || u.status === body.p_status) && (!body.p_batch || u.batch_id === body.p_batch))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((u) => ({ id: u.id, file_name: u.file_name, mime_type: u.mime_type, kind: u.kind_detected ?? u.kind_hint ?? null, status: u.status,
        animal_id: u.animal_id ?? null, visibility: u.visibility, report_date: u.report_date ?? null, retake_tip: u.retake_tip ?? null, fields_total: 0, fields_pending: 0, created_at: u.created_at, batch_id: u.batch_id ?? null }));
    case "upload_create": {
      const dup = rows("uploads").find((u) => u.owner_id === ME && u.file_sha256 && u.file_sha256 === body.p_sha256);
      if (dup) return [{ upload_id: dup.id, duplicate: true, first_added_at: dup.created_at }];
      const id = randomUUID();
      rows("uploads").push({ id, owner_id: ME, file_path: body.p_file_path, file_name: body.p_file_name ?? body.p_file_path.split("/").pop(), mime_type: body.p_mime, size_bytes: body.p_size,
        file_sha256: body.p_sha256, source: body.p_source ?? "app", batch_id: body.p_batch_id ?? null, kind_hint: body.p_kind_hint ?? null, animal_id: body.p_animal_id ?? null,
        visibility: body.p_visibility ?? "private", status: "queued", created_at: new Date().toISOString() });
      return [{ upload_id: id, duplicate: false, first_added_at: null }];
    }
    case "upload_find_duplicate": return rows("uploads").filter((u) => u.owner_id === ME && u.file_sha256 === body.p_sha256)
      .map((u) => ({ upload_id: u.id, first_added_at: u.created_at, status: u.status, file_name: u.file_name }));
    case "my_entries": return rows("entries").map((e) => { const ev = rows("events").find((x) => x.id === e.event_id);
      return { entry_id: e.id, event_id: e.event_id, event_name: ev?.name ?? null, starts_on: ev?.starts_on ?? null, class_id: e.class_id ?? null, class_name: null, horse_name: e.horse_name,
        rider_name: e.rider_name, status: e.status, fee_cents: e.fee_cents ?? null, back_number: null, draw_position: null, ride_at: null, entries_close_at: ev?.entries_close_at ?? null, payment_link: null }; });
    // First-run setup.
    case "setup_start": return [{ session_id: "5e000000-0000-4000-8000-000000000001", asked: 0, estimated_total: body.p_estimated_total ?? 6, answered: [], add_later: [] }];
    case "setup_answer": return [{ status: "ok", asked: 1, estimated_total: body.p_estimated_total ?? 6 }];
    case "setup_finish": { const a = rows("accounts").find((x) => x.user_id === ME); if (a) a.setup_done_at = new Date().toISOString(); return new Date().toISOString(); }
    default: return undefined;
  }
}

// A sample answer must have the backend function's columns (rows) or a single value.
function shapeProblem(name, out) {
  const fn = SCHEMA.functions[name]?.[0];
  if (!fn || out == null) return null;
  if (fn.returns === "rows") {
    if (!Array.isArray(out)) return `horsegpt.${name} returns rows; the mock answered ${typeof out}`;
    if (fn.columns?.length) for (const r of out) for (const k of Object.keys(r ?? {})) if (!fn.columns.includes(k)) return `horsegpt.${name} has no column ${k}`;
  }
  return null;
}

// ---------------------------------------------------------------- the server
function send(res, code, body, headers = {}) {
  res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", ...headers });
  res.end(body === undefined || (body === null && code === 204) ? "" : JSON.stringify(body));
}
const notFoundFn = (name) => ({ code: "PGRST202", message: `Could not find the function horsegpt.${name} in the schema cache` });
const notFoundTable = (name) => ({ code: "PGRST205", message: `Could not find the table 'horsegpt.${name}' in the schema cache` });
const fail = { code: "XX000", message: "sample failure" };
const CARE_TABLES = new Set(["animals", "care_records", "calendar_events", "expenses", "event_reminders", "care_helper_asks"]);

function answerRpc(req, res, name, body) {
  if (!hasFunction(name)) return send(res, 404, notFoundFn(name));
  const gate = r6Gate(name);
  if (gate) return send(res, gate.code, gate.body);
  let out = rpcR6(name, body);
  if (out === undefined) out = rpcR2(name, body);
  if (out === undefined) out = rpc(name, body);
  if (out === undefined) { const e = emptyAnswer(name); return send(res, e.status, e.body); }
  if (out && typeof out === "object" && !Array.isArray(out) && "__error" in out) return send(res, 400, { message: out.__error });
  const problem = shapeProblem(name, out);
  if (problem) { console.error(`[mock] ${problem}`); return send(res, 500, { code: "MOCK1", message: `mock answer doesn't match the backend: ${problem}` }); }
  return send(res, out === null && SCHEMA.functions[name][0].returns === "void" ? 204 : 200, out);
}

function answerTable(req, res, table, url, body) {
  if (!hasTable(table)) return send(res, 404, notFoundTable(table));
  const gate = r6Gate(table);
  if (gate) return send(res, gate.code, gate.body);
  if (r5Fails(table) || (careMode === "fail" && CARE_TABLES.has(table) && req.method === "GET")) return send(res, 500, fail);
  if (fresh && table === "app_runs" && req.method === "GET") { // a first upload: the example's saved runs don't count as "already here"
    const keep = rows("app_runs");
    setRows("app_runs", keep.filter((r) => r.source !== "upload"));
    const r = tableRequest(table, req.method, url, body, req.headers, ME);
    setRows("app_runs", keep);
    return send(res, r.status, r.body, { ...(r.headers ?? {}), "Access-Control-Expose-Headers": "Content-Range" });
  }
  const r = tableRequest(table, req.method, url, body, req.headers, ME);
  return send(res, r.status, r.body, { ...(r.headers ?? {}), "Access-Control-Expose-Headers": "Content-Range" });
}

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
    // Switches for the screen scripts.
    if (url.pathname === "/__r5") return send(res, 200, controlR5(url));
    if (url.pathname === "/__plan") { planMode = url.searchParams.get("mode"); if (planMode === "normal") planMode = null; return send(res, 200, { planMode }); }
    if (planMode && url.pathname === "/rest/v1/rpc/my_plan") return planMode === "fail" ? send(res, 500, { code: "XX000", message: "sample failure" }) : send(res, 200, myPlan());
    if (url.pathname === "/rest/v1/plans" && req.method === "GET") return planMode === "fail" ? send(res, 500, { code: "XX000", message: "sample failure" }) : send(res, 200, PLAN_ROWS);
    if (url.pathname === "/__r6") return send(res, 200, r6Mode(url.searchParams.get("mode")));
    if (handleR7(req, res, url, body)) return; // wave R7 sample data, off until GET /__r7?on=1
    if (w5Route(req, res, url, body, send)) return; // Wave 5 (social rewire, groups, learn, content); checked before r8
    if (r8Route(req, res, url, body, send)) return; // social screens (feed, messages, notifications)
    const w4 = wave4Supabase(req, url, body); // wave 4: breeding, stallions, market, sales
    if (w4) return send(res, w4.code, w4.body);
    if (url.pathname === "/__nobucket") { noBucket = url.searchParams.get("on") === "1"; return send(res, 200, { noBucket }); }
    if (url.pathname === "/__reset") { for (const k of Object.keys(store)) delete store[k]; Object.assign(store, structuredClone(seeded)); return send(res, 200, { reset: true }); }
    if (url.pathname === "/__fresh") { fresh = url.searchParams.get("on") === "1"; return send(res, 200, { fresh }); }
    if (url.pathname === "/__care") {
      careMode = url.searchParams.get("mode") ?? "normal";
      seedCare();
      return send(res, 200, { mode: careMode });
    }
    if (url.pathname === "/__cookie") return send(res, 200, { name: "sb-localhost-auth-token", value: `base64-${b64(SESSION)}` });
    // Auth.
    if (url.pathname === "/auth/v1/user") return req.headers.authorization === `Bearer ${TOKEN}` ? send(res, 200, USER) : send(res, 401, { message: "not signed in" });
    if (url.pathname.startsWith("/auth/v1/")) return send(res, 200, {});
    // PostgREST.
    if (url.pathname.startsWith("/rest/v1/rpc/")) return answerRpc(req, res, url.pathname.slice("/rest/v1/rpc/".length), body);
    if (url.pathname.startsWith("/rest/v1/")) return answerTable(req, res, url.pathname.slice("/rest/v1/".length), url, body);
    // Storage.
    if (url.pathname.startsWith("/storage/v1/object/sign/")) return send(res, 200, (body.paths ?? []).map((p) => ({ path: p, signedURL: null, error: "mock" })));
    if (url.pathname.startsWith("/storage/v1/object/") && req.method === "POST" && noBucket) return send(res, 400, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" });
    if (url.pathname.startsWith("/storage/v1/object/") && req.method === "POST") return send(res, 200, { Id: randomUUID(), Key: url.pathname.slice("/storage/v1/object/".length) });
    if (url.pathname.startsWith("/storage/v1/")) return send(res, 200, {});
    send(res, 404, { message: "unknown mock route" });
  });
}).listen(PORT, () => console.log(`mock supabase on :${PORT}`));

