// Dev/test stand-in that serves only what the barn care screens (scripts/mock-w2b.mjs) need: sign-in, the sample barn and horses,
// the barn care tables and functions. Use it when the shared scripts/mock-supabase.mjs will not start.
//   node scripts/mock-w2b-server.mjs                       listens on :55701 (MOCK_SUPABASE_PORT)
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:55701 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock npx next dev -p 55702
//   MOCK_SUPABASE=http://localhost:55701 BASE_URL=http://localhost:55702 npx playwright test w2b.spec.ts
// Sample data only. GET /__care?mode=normal|empty resets everything; /__w2b?missing=1 makes the barn care tables "not there yet".
import http from "node:http";
import { randomUUID } from "node:crypto";
import { careTables } from "./mock-care.mjs";
import { W2B_TABLES, afterW2bWrite, rpcW2b, w2bTables } from "./mock-w2b.mjs";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 55701);
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "sample.rider@example.test" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.mock`;
const SESSION = { access_token: TOKEN, refresh_token: "mock-refresh", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800, user: USER };

// ---- a tiny PostgREST filter
function test(row, col, expr) {
  const v = row[col];
  const neg = expr.startsWith("not.");
  const e = neg ? expr.slice(4) : expr;
  const [op, ...rest] = e.split(".");
  const arg = rest.join("."); // URLSearchParams has already decoded it
  let ok;
  switch (op) {
    case "eq": ok = String(v) === arg; break;
    case "neq": ok = String(v) !== arg; break;
    case "gte": ok = v != null && String(v) >= arg; break;
    case "gt": ok = v != null && String(v) > arg; break;
    case "lte": ok = v != null && String(v) <= arg; break;
    case "lt": ok = v != null && String(v) < arg; break;
    case "like": ok = v != null && new RegExp("^" + arg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$").test(String(v)); break;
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
    out = [...out].sort((a, b) => { for (const [k, dir] of keys) { const x = a[k] ?? "", y = b[k] ?? ""; if (x < y) return dir === "desc" ? 1 : -1; if (x > y) return dir === "desc" ? -1 : 1; } return 0; });
  }
  const limit = Number(params.get("limit"));
  return limit ? out.slice(0, limit) : out;
}

let care = careTables(USER.id);
const barnOf = () => care.profiles?.find((p) => p.kind === "farm")?.id ?? null;
let gone = false;
let qlClient = false; // /__ql?client=1 adds a client "Jo Rivera" to the barn team (Quick log bills a client that exists)
const reset = (mode) => { care = careTables(USER.id, mode); Object.assign(care, w2bTables(USER.id, mode, barnOf())); };
reset("normal");
const send = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); };

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => { try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    if (url.pathname === "/__cookie") return send(res, 200, { name: "sb-localhost-auth-token", value: `base64-${b64(SESSION)}` });
    if (url.pathname === "/__ql") { qlClient = url.searchParams.get("client") === "1"; return send(res, 200, { qlClient }); }
    if (url.pathname.startsWith("/storage/v1/")) { // file storage stand-in: accepts uploads, lists nothing
      if (req.method === "POST" && url.pathname.includes("/object/list/")) return send(res, 200, []);
      return send(res, 200, req.method === "DELETE" ? [] : { Key: url.pathname.slice(12) });
    }
    if (url.pathname === "/__care") { qlClient = false; reset(url.searchParams.get("mode") ?? "normal"); return send(res, 200, { ok: true }); }
    if (url.pathname === "/__w2b") { gone = url.searchParams.get("missing") === "1"; if (url.searchParams.get("empty") === "1") Object.assign(care, w2bTables(USER.id, "empty", barnOf())); return send(res, 200, { gone }); }
    if (url.pathname === "/__riding" || url.pathname === "/__weather") return send(res, 200, {});
    if (url.pathname === "/auth/v1/user") return req.headers.authorization === `Bearer ${TOKEN}` ? send(res, 200, USER) : send(res, 401, { message: "not signed in" });
    if (url.pathname.startsWith("/auth/v1/")) return send(res, 200, {});
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.slice("/rest/v1/rpc/".length);
      if (gone && ["checklist_progress", "checklist_tick", "checklist_all_done", "feed_board", "feed_tick", "inventory_low"].includes(name)) return send(res, 404, { code: "PGRST202", message: `Could not find the function horsegpt.${name}` });
      let out = rpcW2b(name, body, care);
      if (name === "barn_team" && qlClient && Array.isArray(out)) out = [...out, { member_id: "44444444-4444-4444-8444-000000000009", user_id: "00000000-0000-4000-8000-0000000000c1", display_name: "Jo Rivera", role: "client", can_see_health: false, can_see_money: false, can_edit: false, all_horses: false, horse_ids: [], acts_for_owner: false, accepted_at: "2026-03-01T00:00:00Z" }];
      if (out && typeof out === "object" && "__error" in out) return send(res, 400, { message: out.__error });
      return send(res, 200, out === undefined ? [] : out);
    }
    if (url.pathname === "/rest/v1/accounts") {
      const acc = { user_id: USER.id, first_name: "Sample", last_name: "Rider", member_no: 1024, status: "active", setup_done_at: "2026-09-01T00:00:00Z", city: "Weatherford", residence_state: "TX", roles: ["rider", "farm"], photo_path: null };
      return send(res, 200, single ? acc : [acc]);
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      const table = url.pathname.slice("/rest/v1/".length);
      if (gone && W2B_TABLES.includes(table)) return send(res, 404, { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` });
      const rows = (care[table] ??= []);
      if (req.method === "GET") { const r = query(rows, url.searchParams); return send(res, 200, single ? r[0] ?? null : r); }
      if (req.method === "POST") {
        const now = new Date().toISOString();
        const added = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: now, created_by: USER.id, ...r }));
        if (table === "checklist_ticks" && added.some((a) => rows.some((r) => r.checklist_id === a.checklist_id && r.item_key === a.item_key && r.on_date === a.on_date))) return send(res, 409, { code: "23505", message: "duplicate key value" });
        for (const a of added) if (table === "checklist_ticks" || table === "feed_ticks") { a.done_by = USER.id; a.done_at = now; }
        rows.push(...added);
        afterW2bWrite(table, added);
        return send(res, 201, single ? added[0] : added);
      }
      if (req.method === "PATCH") { const hit = query(rows, url.searchParams); hit.forEach((r) => Object.assign(r, body)); afterW2bWrite(table, hit); return send(res, 200, single ? hit[0] ?? null : hit); }
      if (req.method === "DELETE") { const hit = new Set(query(rows, url.searchParams)); care[table] = rows.filter((r) => !hit.has(r)); return send(res, 204); }
    }
    send(res, 404, { message: "unknown mock route" });
  } catch (e) { console.error(e); send(res, 500, { code: "XX000", message: String(e) }); } });
}).listen(PORT, () => console.log(`barn care mock on :${PORT}`));
