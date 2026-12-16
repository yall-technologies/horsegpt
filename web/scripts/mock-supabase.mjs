// Dev-only stand-in for Supabase, so the signed-in screens can be opened and screenshotted on a machine
// with no Supabase running. Never used in production or CI. Sample data only (no real people).
//
//   node scripts/mock-supabase.mjs            # listens on :4011
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4011 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock npm run start
//   then set the cookie from GET http://localhost:4011/__cookie (name + value) in the browser.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { rpcR2, restR2, missing } from "./mock-data-r2.mjs";
import { careTables, query } from "./mock-care.mjs";
import { rpcR5, restR5, controlR5 } from "./mock-data-r5.mjs";
import { r6Mode, restR6, rpcR6 } from "./mock-data-r6.mjs";
import { handleR7 } from "./mock-data-r7.mjs";
import { r8Route } from "./mock-data-r8.mjs";
import { RIDING_TABLES, ridingTables, upsert, weatherRoute } from "./mock-riding.mjs";
import { W2B_TABLES, afterW2bWrite, rpcW2b, w2bTables } from "./mock-w2b.mjs";
// mock-learn.mjs was never committed (6b21208); load it only if it is there.
const { learnRoute } = await import("./mock-learn.mjs").catch(() => ({ learnRoute: () => false }));
import { communityRoute } from "./mock-b.mjs";
import { w2cMock } from "./mock-w2c.mjs"; // wave 2 group c: vitals, medicine plans, alerts, expenses
import { w2dMock } from "./mock-w2d.mjs"; // wave 2 group d: vet practice tools, barn invoices, a Stripe look-alike
import { routeC, seedC } from "./mock-c.mjs"; // group c: event visit, video, timing files, auctions
import { eMock } from "./mock-e.mjs"; // group E: race picks, stock, for sale, business
import { w2a } from "./mock-w2a.mjs"; // wave 2 group a: barn team, chores, reminders, calendar link
import { readFileSync } from "node:fs";
import { applyDecisions, buildProposal, normName } from "../lib/extract/core.ts";
import { exampleContext, exampleExtractions } from "../lib/extract/example.ts";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 4011);
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "sample.rider@example.test" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.mock`;
const SESSION = { access_token: TOKEN, refresh_token: "mock-refresh", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user: USER };

let care = { ...careTables(USER.id), ...ridingTables(USER.id) };
const barnOf = () => care.profiles?.find((p) => p.kind === "farm")?.id ?? null;
let w2bGone = false; // GET /__w2b?missing=1: the barn care tables answer "not there yet"
Object.assign(care, w2bTables(USER.id, "normal", barnOf()));
let ridingGone = false; // GET /__riding?missing=1: the riding tables answer "not there yet"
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
let careFail = false;
const eHandle = eMock(USER.id, () => care);
const w2aRoute = w2a(USER.id);
const w2cHandle = w2cMock(USER.id);
const w2dHandle = w2dMock(USER.id, PORT);
let eAdmin = false; // GET /__e_admin?on=1: the sample member is an admin (admin screens)
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const chats = new Map();
function addChat(title, hoursAgo, msgs = []) {
  const id = randomUUID();
  chats.set(id, { id, title, updated_at: ago(hoursAgo), msgs: msgs.map((m) => ({ id: randomUUID(), citations: [], actions: [], created_at: ago(hoursAgo), ...m })) });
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

// Smart uploads, results and events: a small in-memory table store with the PostgREST filters the app uses.
// Seeded with the worked example (BRAZILLIONAIRE's paper and his dam's Equistat report).
const tables = { uploads: [], extraction_jobs: [], records: [], results: [], events: [], entries: [] };
{
  const ex = JSON.parse(readFileSync(new URL("../tests/fixtures/extracted-example.json", import.meta.url), "utf8"));
  const extractions = exampleExtractions(ex);
  const ctx = exampleContext(ex);
  const p = buildProposal(extractions, ctx);
  const yes = { horse: "yes", dam: "link", sire: "create", people: "link", results: "add" };
  for (const st of p.steps) if (st.kind === "possible") yes[st.id] = "yes";
  const { record } = applyDecisions(p, yes, extractions);
  const RECORD = "11111111-1111-4111-8111-111111111111";
  tables.records.push({ id: RECORD, kind: "horse", name: "BRAZILLIONAIRE", reg_no: "6013271", data: record, upload_id: "22222222-2222-4222-8222-222222222222", created_at: ago(1) });
  for (const r of ctx.records) tables.records.push({ ...r, id: randomUUID(), reg_no: null, data: {} });
  tables.uploads.push({ id: "22222222-2222-4222-8222-222222222222", files: p.files.map((f) => ({ ...f, sha256: "" })), note: "Here are his papers and an Equistat report",
    status: "saved", proposal: p, extractions, decisions: yes, record_id: RECORD, created_at: ago(1) });
  tables.uploads.push({ id: "33333333-3333-4333-8333-333333333333", files: p.files.map((f) => ({ ...f, sha256: "" })), note: "Here are his papers and an Equistat report",
    status: "needs_review", proposal: p, extractions, decisions: null, record_id: null, created_at: ago(0.5) });
  const row = (r, extra) => ({ id: r.id, owner_id: null, record_id: null, horse_name: r.horse_name, event_name: r.event, event_date: r.date, city: r.place_name ?? null,
    producer: r.producer ?? null, class_name: r.class_name ?? null, division: r.division ?? null, place: r.place, tie: false, money: r.money, time_text: r.time ?? null,
    rider: r.rider, source_kind: "registry", source_label: r.source, status: "official", has_pedigree: r.has_pedigree, ...extra });
  for (const r of ctx.results) tables.results.push(row(r, normName(r.horse_name ?? "") === "HEAVENS SAKES" ? { record_id: RECORD } : r.horse_name === "BRAZILLIONAIRE" ? { record_id: RECORD, source_kind: "confirmed", source_label: "You confirmed", status: "confirmed" } : {}));
  for (const r of p.reportResults) tables.results.push({ id: randomUUID(), owner_id: USER.id, record_id: RECORD, horse_name: "HEAVENS SAKES", event_name: r.event, event_date: r.date,
    city: null, producer: null, class_name: r.className, division: r.division, place: r.place, tie: r.tie, money: r.money, time_text: null, rider: r.rider,
    source_kind: r.source.kind, source_label: r.source.label, status: "from-upload", has_pedigree: true });
  const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  tables.events.push(
    { id: randomUUID(), name: "The BROTY 2026", starts_on: "2026-07-15", ends_on: "2026-07-19", city: "Fort Worth, TX", producer: "Wild West Promotions", entries_close_at: null, status: "results_in" },
    { id: randomUUID(), name: "Xtreme Mini Million Grand Prix", starts_on: "2026-02-19", ends_on: "2026-02-22", city: "Stephenville, TX", producer: null, entries_close_at: null, status: "final" },
    { id: randomUUID(), name: "Diamond Classic 2024", starts_on: "2024-04-15", ends_on: "2024-04-15", city: "Abilene, TX", producer: null, entries_close_at: null, status: "final" },
    { id: randomUUID(), name: "Xtreme Las Vegas Fall Classic", starts_on: "2023-10-31", ends_on: "2023-10-31", city: "Las Vegas, NV", producer: "Burns Events LLC", entries_close_at: null, status: "final" },
    { id: "44444444-4444-4444-8444-444444444444", name: "Sample: Winter Series barrel race", starts_on: day(9), ends_on: day(10), city: "Sample town, TX", producer: "Sample producer", entries_close_at: `${day(3)}T23:00:00Z`, status: "published" },
    { id: randomUUID(), name: "Sample: weekend jackpot", starts_on: day(0), ends_on: day(1), city: "Sample town, TX", producer: "Sample producer", entries_close_at: null, status: "published" },
    { id: randomUUID(), name: "Sample: spring futurity", starts_on: day(60), ends_on: day(63), city: "Sample town, OK", producer: "Sample producer", entries_close_at: `${day(40)}T23:00:00Z`, status: "published" },
  );
  tables.entries.push({ id: randomUUID(), event_id: "44444444-4444-4444-8444-444444444444", entrant_id: USER.id, horse_name: "BRAZILLIONAIRE" });
}

seedC(tables, USER.id);

// Screens of a first upload turn this on, so the example's saved rows don't count as "already here".
const seeded = structuredClone(tables); // /__reset puts this back, so screen runs don't leak into each other
let fresh = false;
let noBucket = false; // screens of the "storage not switched on yet" state
const unq = (v) => v.replace(/^"|"$/g, "");
function matches(row, key, expr) {
  if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(key)) return true;
  const val = row[key];
  const [op, ...rest] = expr.split(".");
  const arg = rest.join(".");
  switch (op) {
    case "eq": return String(val) === unq(arg);
    case "neq": return String(val) !== unq(arg);
    case "is": return arg === "null" ? val == null : String(val) === arg;
    case "not": { const [op2, ...r2] = arg.split("."); return !matches(row, key, `${op2}.${r2.join(".")}`); }
    case "in": { const list = arg.replace(/^\(|\)$/g, "").split(",").map(unq); return list.includes(String(val)); }
    case "cs": { let want; try { want = JSON.parse(arg); } catch { return false; } return Array.isArray(val) && want.every((w) => val.some((x) => Object.entries(w).every(([k, v]) => x[k] === v))); }
    default: return true;
  }
}
function tableRoute(req, res, name, url, body) {
  const rows = tables[name];
  const filtered = () => rows.filter((r) => [...url.searchParams.entries()].every(([k, v]) => matches(r, k, v)));
  const wantObject = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  const embed = (r) => r;
  if (req.method === "GET") {
    let out = filtered();
    if (name === "results" && fresh) out = out.filter((r) => r.status !== "from-upload");
    const order = url.searchParams.get("order");
    if (order) { const [col, dir] = order.split("."); out = [...out].sort((a, b) => String(a[col] ?? "").localeCompare(String(b[col] ?? "")) * (dir === "desc" ? -1 : 1)); }
    const limit = Number(url.searchParams.get("limit") ?? 0);
    if (limit) out = out.slice(0, limit);
    out = out.map(embed);
    return send(res, 200, wantObject ? (out[0] ?? null) : out);
  }
  if (req.method === "POST") {
    const list = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), owner_id: USER.id, ...r }));
    rows.push(...list);
    return send(res, 201, wantObject ? list[0] : list);
  }
  if (req.method === "PATCH") {
    const hit = filtered();
    for (const r of hit) Object.assign(r, body);
    return send(res, 200, wantObject ? hit[0] ?? null : hit);
  }
  return send(res, 405, { message: "not here" });
}

function send(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
const one = (req, row) => (String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? row : row == null ? [] : [row]);

function rpc(name, body) {
  const list = () => [...chats.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(({ id, title, updated_at }) => ({ id, title, updated_at }));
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
    case "my_blocks": return [];
    case "my_invites": return [];
    case "results_confirm_for_record": return null;
    default: return [];
  }
}

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
    if (url.pathname === "/__w2a" || url.pathname === "/__care" || url.pathname === "/__w2b" || url.pathname === "/__w2d") w2cHandle.off();
    if (url.pathname === "/__care" || url.pathname === "/__w2b" || url.pathname === "/__w2c" || url.pathname === "/__w2d") w2aRoute.off();
    if (url.pathname === "/__w2a" || url.pathname === "/__care" || url.pathname === "/__w2b" || url.pathname === "/__w2c") w2dHandle.off();
    if (w2dHandle(req, res, url, body, send, raw)) return; // wave 2 group d sample data (vet practice, barn invoices, Stripe look-alike)
    if (w2cHandle(req, res, url, body, send)) return; // wave 2 group c sample data (own animals, care records, expenses...)
    if (url.pathname === "/__r5") return send(res, 200, controlR5(url));
    if (url.pathname === "/__plan") { planMode = url.searchParams.get("mode"); if (planMode === "normal") planMode = null; return send(res, 200, { planMode }); }
    if (planMode && url.pathname === "/rest/v1/rpc/my_plan") return planMode === "fail" ? send(res, 500, { code: "XX000", message: "sample failure" }) : send(res, 200, myPlan());
    if (url.pathname === "/rest/v1/plans" && req.method === "GET") return planMode === "fail" ? send(res, 500, { code: "XX000", message: "sample failure" }) : send(res, 200, PLAN_ROWS);
    if (handleR7(req, res, url, body)) return; // wave R7 sample data, off until GET /__r7?on=1
    if (r8Route(req, res, url, body, send)) return; // social screens (feed, messages, notifications)
    if (learnRoute(req, res, url, body, send, USER.id)) return;
    if (communityRoute(req, res, url, body, raw, send)) return;
    if (routeC(req, res, url, body, tables)) return;
    if (url.pathname === "/__e_admin") { eAdmin = url.searchParams.get("on") === "1"; return send(res, 200, { eAdmin }); }
    if (url.pathname === "/rest/v1/admins" && eAdmin) return send(res, 200, one(req, { user_id: USER.id }));
    if (eHandle(req, url, body, (c, b) => send(res, c, b))) return;
    { const w = w2aRoute(req, url, body); if (w) return send(res, w[0], w[1]); }
    if (url.pathname === "/__nobucket") { noBucket = url.searchParams.get("on") === "1"; return send(res, 200, { noBucket }); }
    if (url.pathname === "/__reset") { for (const k of Object.keys(tables)) tables[k] = structuredClone(seeded[k]); return send(res, 200, { reset: true }); }
    if (url.pathname === "/__fresh") { fresh = url.searchParams.get("on") === "1"; return send(res, 200, { fresh }); }
    if (url.pathname === "/__r6") return send(res, 200, r6Mode(url.searchParams.get("mode")));
    if (url.pathname === "/__cookie") return send(res, 200, { name: "sb-localhost-auth-token", value: `base64-${b64(SESSION)}` });
    if (url.pathname === "/auth/v1/user") {
      return (req.headers.authorization === `Bearer ${TOKEN}`) ? send(res, 200, USER) : send(res, 401, { message: "not signed in" });
    }
    if (url.pathname.startsWith("/auth/v1/")) return send(res, 200, {});
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.slice("/rest/v1/rpc/".length);
      if (!w2bGone) { const w2 = rpcW2b(name, body, care); if (w2 !== undefined) { if (w2 && typeof w2 === "object" && "__error" in w2) return send(res, 400, { message: w2.__error }); return send(res, 200, w2); } }
      else if (["checklist_progress", "checklist_tick", "checklist_all_done", "feed_board", "feed_tick", "inventory_low"].includes(name)) return send(res, 404, { code: "PGRST202", message: `Could not find the function horsegpt.${name}` });
      const r6 = rpcR6(name, body);
      if (r6) return send(res, r6.code, r6.body);
      const r5 = rpcR5(name, body);
      const r2 = r5 !== undefined ? r5 : rpcR2(name, body);
      if (r2 === missing) return send(res, 404, { code: "PGRST202", message: `Could not find the function horsegpt.${name}` });
      const out = r2 !== undefined ? r2 : rpc(name, body);
      if (out && typeof out === "object" && "__error" in out) return send(res, 400, { message: out.__error });
      return send(res, 200, out);
    }
    if (url.pathname === "/rest/v1/accounts") {
      return send(res, 200, one(req, { user_id: USER.id, first_name: "Sample", last_name: "Rider", member_no: 1024, status: "active",
        setup_done_at: ago(100), city: "Weatherford", residence_state: "TX", roles: ["rider", "farm", "breeder"], photo_path: null }));
    }
    if (url.pathname === "/__care") {
      const mode = url.searchParams.get("mode") ?? "normal";
      care = { ...careTables(USER.id, mode === "fail" ? "normal" : mode), ...ridingTables(USER.id, mode === "fail" ? "normal" : mode) };
      Object.assign(care, w2bTables(USER.id, mode === "fail" ? "normal" : mode, barnOf()));
      careFail = mode === "fail";
      return send(res, 200, { mode });
    }
    if (url.pathname === "/__w2b") { w2bGone = url.searchParams.get("missing") === "1"; if (url.searchParams.get("empty") === "1") Object.assign(care, w2bTables(USER.id, "empty", barnOf())); return send(res, 200, { w2bGone }); }
    const w = weatherRoute(url, `http://localhost:${PORT}`);
    if (w) return send(res, w[0], w[1]);
    if (url.pathname === "/__riding") { ridingGone = url.searchParams.get("missing") === "1"; if (url.searchParams.get("empty") === "1") Object.assign(care, ridingTables(USER.id, "empty")); return send(res, 200, { ridingGone }); }
    const table = url.pathname.slice("/rest/v1/".length);
    const r5rows = req.method === "GET" ? restR5(table, url) : undefined;
    if (r5rows) return send(res, 200, String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? r5rows[0] : r5rows);
    const r6 = url.pathname.startsWith("/rest/v1/") ? restR6(table, url, req.method, body) : undefined;
    if (r6) return send(res, r6.code, r6.body);
    if (w2bGone && W2B_TABLES.includes(table)) return send(res, 404, { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` });
    if (ridingGone && RIDING_TABLES.includes(table)) return send(res, 404, { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` });
    if (url.pathname.startsWith("/rest/v1/") && table in tables) return tableRoute(req, res, table, url, body);
    if (url.pathname.startsWith("/rest/v1/") && table in care) {
      if (careFail && table !== "profiles") return send(res, 500, { code: "XX000", message: "sample failure" });
      const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
      if (req.method === "GET") {
        const rows = query(care[table], url.searchParams);
        return send(res, 200, single ? rows[0] ?? null : rows);
      }
      if (req.method === "POST") {
        const up = upsert(care[table], url, body);
        if (up) return send(res, 201, single ? up[0] : up);
        const now = new Date().toISOString();
        const added = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: now, ...r }));
        care[table].push(...added);
        afterW2bWrite(table, added);
        return send(res, 201, single ? added[0] : added);
      }
      if (req.method === "PATCH") {
        const hit = query(care[table], url.searchParams);
        hit.forEach((r) => Object.assign(r, body));
        afterW2bWrite(table, hit);
        return send(res, 200, single ? hit[0] ?? null : hit);
      }
      if (req.method === "DELETE") {
        const hit = new Set(query(care[table], url.searchParams));
        care[table] = care[table].filter((r) => !hit.has(r));
        return send(res, 204);
      }
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      const r2 = restR2(url.pathname.slice("/rest/v1/".length), url, req.method, body);
      if (r2 !== undefined) return send(res, req.method === "POST" ? 201 : 200, String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? r2[0] ?? null : r2);
      return send(res, 200, one(req, null));
    }
    if (url.pathname.startsWith("/storage/v1/object/sign/")) return send(res, 200, (body.paths ?? []).map((p) => ({ path: p, signedURL: null, error: "mock" })));
    if (url.pathname.startsWith("/storage/v1/object/") && req.method === "POST" && noBucket) return send(res, 400, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" });
    if (url.pathname.startsWith("/storage/v1/object/") && req.method === "POST") return send(res, 200, { Id: randomUUID(), Key: url.pathname.slice("/storage/v1/object/".length) });
    if (url.pathname.startsWith("/storage/v1/")) return send(res, 200, {});
    send(res, 404, { message: "unknown mock route" });
  });
}).listen(PORT, () => console.log(`mock supabase on :${PORT}`));
