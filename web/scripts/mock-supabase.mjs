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

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 4011);
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "sample.rider@example.test" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.mock`;
const SESSION = { access_token: TOKEN, refresh_token: "mock-refresh", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user: USER };

let care = careTables(USER.id);
let careFail = false;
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
    default: return [];
  }
}

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const body = raw ? JSON.parse(raw) : {};
    if (url.pathname === "/__cookie") return send(res, 200, { name: "sb-localhost-auth-token", value: `base64-${b64(SESSION)}` });
    if (url.pathname === "/auth/v1/user") {
      return (req.headers.authorization === `Bearer ${TOKEN}`) ? send(res, 200, USER) : send(res, 401, { message: "not signed in" });
    }
    if (url.pathname.startsWith("/auth/v1/")) return send(res, 200, {});
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.slice("/rest/v1/rpc/".length);
      const r2 = rpcR2(name, body);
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
      care = careTables(USER.id, mode === "fail" ? "normal" : mode);
      careFail = mode === "fail";
      return send(res, 200, { mode });
    }
    const table = url.pathname.slice("/rest/v1/".length);
    if (url.pathname.startsWith("/rest/v1/") && table in care) {
      if (careFail && table !== "profiles") return send(res, 500, { code: "XX000", message: "sample failure" });
      const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
      if (req.method === "GET") {
        const rows = query(care[table], url.searchParams);
        return send(res, 200, single ? rows[0] ?? null : rows);
      }
      if (req.method === "POST") {
        const now = new Date().toISOString();
        const added = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: now, ...r }));
        care[table].push(...added);
        return send(res, 201, single ? added[0] : added);
      }
      if (req.method === "PATCH") {
        const hit = query(care[table], url.searchParams);
        hit.forEach((r) => Object.assign(r, body));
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
    if (url.pathname.startsWith("/storage/v1/")) return send(res, 200, {});
    send(res, 404, { message: "unknown mock route" });
  });
}).listen(PORT, () => console.log(`mock supabase on :${PORT}`));
