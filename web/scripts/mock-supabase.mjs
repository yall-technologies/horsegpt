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
import { SCHEMA, hasFunction, hasTable, rows, setRows, store, tableRequest, emptyAnswer, calendarRange } from "./mock-real.mjs";
import { rpcR2, seedR2 } from "./mock-data-r2.mjs";
import { mockAccounts, mockOwn, rpcAiPool } from "./mock-ai-pool.mjs"; // fake AI accounts pool
import { careTables } from "./mock-care.mjs";
import { controlR5, seedR5, r5Fails } from "./mock-data-r5.mjs";
import { r6Mode, r6Gate, rpcR6 } from "./mock-data-r6.mjs";
import { handleR7 } from "./mock-data-r7.mjs";
import { r8Route, seedR8 } from "./mock-data-r8.mjs";
import { ago, day, merge, seedResults } from "./mock-seed-results.mjs";
import { seedHeld } from "./mock-held-rows.mjs"; // settings, phone countries, prompts from the held change files

import { w2a } from "./mock-w2a.mjs"; // wave 2 group a: barn team, chores, reminders, calendar link
import { w2cMock } from "./mock-w2c.mjs"; // wave 2 group c: vitals, medicine plans, alerts, expenses
import { w2dMock } from "./mock-w2d.mjs"; // wave 2 group d: vet practice tools, barn invoices, a Stripe look-alike
import { communityRoute } from "./mock-b.mjs";
import { cardRow } from "./mock-horse-card.mjs";
import { seedW2b, seedRiding, seedC, seedE, seedPlans, rpcPort, missing, afterWrite, gateTable, routePort } from "./mock-port.mjs"; // barn care, riding, events, race picks, stock, plans
// mock-learn.mjs was never committed (6b21208); load it only if it is there.
const { learnRoute } = await import("./mock-learn.mjs").catch(() => ({ learnRoute: () => false }));

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 4011);
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "sample.rider@example.test" };
const ME = USER.id;
const w2aRoute = w2a(USER.id);
const w2cHandle = w2cMock(USER.id);
const w2dHandle = w2dMock(USER.id, PORT);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.mock`;
const SESSION = { access_token: TOKEN, refresh_token: "mock-refresh", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user: USER };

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
let careMode = "normal";
function seedCare() {
  const t = careTables(ME, careMode === "fail" ? "normal" : careMode);
  for (const name of ["care_records", "calendar_events", "expenses", "event_reminders", "care_helper_asks"]) setRows(name, t[name]);
  merge("animals", t.animals);
  merge("profiles", t.profiles);
  seedW2b(ME, careMode === "fail" ? "normal" : careMode);
  seedRiding(ME, careMode === "fail" ? "normal" : careMode);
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
  seedResults(ME);
  seedC(ME);
  seedE(ME);
  seedPlans();
  seedR8();
  seedHeld();
  setRows("ai_accounts", mockAccounts);
  setRows("system_settings", rows("system_settings").map((r) => (r.key in mockOwn ? { ...r, value: mockOwn[r.key] } : r)));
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
    case "resolve_smart_link": return body.p_token === "claim-demo-token"
      ? [{ inviter_yalls_id: null, target_entity_uuid: null, intent: "friend_invite", campaign_tag: "day1", status: "ok" }]
      : [{ inviter_yalls_id: null, target_entity_uuid: null, intent: null, campaign_tag: null, status: "unknown" }];
    case "smart_link_hint": return body.p_token === "claim-demo-token" && body.p_kind === "phone" ? "19" : null;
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
    case "my_care_horse_cards": return rows("animals").filter((a) => a.owner_id === ME && !a.hidden_at && (!body.p_animals || body.p_animals.includes(a.id))).map(cardRow);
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
    case "upload_create_many": return (Array.isArray(body.p_files) ? body.p_files : []).map((f, i) => {
      const [r] = rpc("upload_create", { p_file_path: f.path, p_mime: f.mime, p_size: f.size, p_sha256: f.sha256, p_file_name: f.name, p_kind_hint: body.p_kind_hint, p_animal_id: body.p_animal_id,
        p_visibility: body.p_visibility, p_batch_id: body.p_batch_id, p_source: body.p_source });
      return { ord: i + 1, ...r, first_path: rows("uploads").find((u) => u.id === r.upload_id)?.file_path ?? null, problem: null };
    });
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
  if (name === "news_feed" && rows("news_items").length) return send(res, 200, rows("news_items").map(({ source_id, ...n }) => ({ ...n, source_id, source_name: "Sample News", source_kind: "publication", site_url: null, topics: [] })));
  const pool = rpcAiPool(name, body);
  if (pool !== undefined) return send(res, pool === null ? 204 : 200, pool);
  const port = rpcPort(name, body, ME);
  if (port === missing) return send(res, 404, notFoundFn(name));
  if (port && port.__fail) return send(res, 500, fail);
  let out = port !== undefined ? port : rpcR6(name, body);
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
  const g = gateTable(table, req.method);
  if (g) return send(res, g[0], g[1]);
  if (r5Fails(table) || (careMode === "fail" && CARE_TABLES.has(table) && req.method === "GET")) return send(res, 500, fail);
  if (fresh && table === "app_runs" && req.method === "GET") { // a first upload: the example's saved runs don't count as "already here"
    const keep = rows("app_runs");
    setRows("app_runs", keep.filter((r) => r.source !== "upload"));
    const r = tableRequest(table, req.method, url, body, req.headers, ME);
    setRows("app_runs", keep);
    return send(res, r.status, r.body, { ...(r.headers ?? {}), "Access-Control-Expose-Headers": "Content-Range" });
  }
  const r = tableRequest(table, req.method, url, body, req.headers, ME);
  if (req.method !== "GET" && r.status < 300) afterWrite(table);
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
    if (url.pathname === "/__r6") return send(res, 200, r6Mode(url.searchParams.get("mode")));
    if (handleR7(req, res, url, body)) return; // wave R7 sample data, off until GET /__r7?on=1
    if (r8Route(req, res, url, body, send)) return; // social screens (feed, messages, notifications)
    if (url.pathname === "/__nobucket") { noBucket = url.searchParams.get("on") === "1"; return send(res, 200, { noBucket }); }
    if (url.pathname === "/__reset") { for (const k of Object.keys(store)) delete store[k]; Object.assign(store, structuredClone(seeded)); return send(res, 200, { reset: true }); }
    if (url.pathname === "/__fresh") { fresh = url.searchParams.get("on") === "1"; return send(res, 200, { fresh }); }
    if (url.pathname === "/__care") {
      careMode = url.searchParams.get("mode") ?? "normal";
      seedCare();
      return send(res, 200, { mode: careMode });
    }
    // Wave 2 and community sample data (own routes; they answer only after their own reset call).
    if (url.pathname === "/__w2a" || url.pathname === "/__care" || url.pathname === "/__w2b" || url.pathname === "/__w2d") w2cHandle.off();
    if (url.pathname === "/__care" || url.pathname === "/__w2b" || url.pathname === "/__w2c" || url.pathname === "/__w2d") w2aRoute.off();
    if (url.pathname === "/__w2a" || url.pathname === "/__care" || url.pathname === "/__w2b" || url.pathname === "/__w2c") w2dHandle.off();
    // A stand-in that throws on arguments it doesn't know falls through to the table engine.
    const tryHandle = (fn) => { try { return fn(); } catch (e) { console.error(`[mock] sample handler skipped: ${e.message}`); return false; } };
    if (tryHandle(() => w2dHandle(req, res, url, body, send, raw))) return;
    if (tryHandle(() => w2cHandle(req, res, url, body, send))) return;
    if (tryHandle(() => learnRoute(req, res, url, body, send, USER.id))) return;
    if (tryHandle(() => communityRoute(req, res, url, body, raw, send))) return;
    { const w = tryHandle(() => w2aRoute(req, url, body)); if (w) return send(res, w[0], w[1]); }
    { const pr = routePort(url, `http://localhost:${PORT}`, ME); if (pr) return send(res, pr[0], pr[1]); }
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

