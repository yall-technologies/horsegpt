// Dev/test-only layer in front of scripts/mock-supabase.mjs for the private-test screens: phone sign-in codes,
// tester feedback (support tickets + screenshot upload) and phone invites. Everything else is passed through.
// Never used in production. Sample data only.
//
//   node scripts/mock-supabase.mjs                       # :4011
//   UPSTREAM=http://localhost:4011 node scripts/mock-w1b.mjs   # :4013
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4013 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock FEEDBACK_BUTTON=1 npm run start
//
// Codes: 123456 is right, anything else is wrong. +1 202 555 0199 always gets "too many codes".
// GET /__w1b shows what was sent (tickets, uploads, texts); GET /__w1b?reset=1 clears it.
import http from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.MOCK_W1B_PORT ?? 4013);
const UPSTREAM = process.env.UPSTREAM ?? "http://localhost:4011";
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "sample.rider@example.test", phone: "15125550123" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", aud: "authenticated", exp: 4102444800 })}.mock`;
const SESSION = { access_token: TOKEN, refresh_token: "mock-refresh", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user: USER };

const log = { tickets: [], uploads: [], texts: [], invites: [], user: [] };
// The signed-in sample member as the app sees it. /__w1b?noemail=1 / ?phone=15125550123 change it; reset puts it back.
let me = { email: USER.email, phone: "" };
const TAKEN = "14065550142"; // a number that already belongs to another account
const SAMPLE = { id: "70000000-0000-4000-8000-000000000001", ticket_no: 41, topic: "plan", subject: "Charged twice for Plus", status: "open", via: "app",
  member_name: "Sample Rider", member_email: "sample.rider@example.test", error_id: null, page_url: "/plans", about_child: false, due_at: null, overdue: false,
  emailed_at: null, created_at: new Date(Date.now() - 86_400_000).toISOString(), updated_at: null, message_count: 1 };

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
function send(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json", ...CORS });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

function forward(req, res, raw) {
  const url = new URL(req.url, UPSTREAM);
  const headers = { ...req.headers, host: url.host };
  delete headers["content-length"];
  const up = http.request(url, { method: req.method, headers }, (r) => {
    const h = Object.fromEntries(Object.entries(r.headers).filter(([k]) => !k.startsWith("access-control-")));
    res.writeHead(r.statusCode ?? 502, { ...h, ...CORS });
    r.pipe(res);
  });
  up.on("error", () => send(res, 502, { message: "upstream mock not running" }));
  up.end(raw);
}

http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let body = {};
    try { body = raw.length && String(req.headers["content-type"] ?? "").includes("json") ? JSON.parse(raw.toString()) : {}; } catch { body = {}; }
    if (req.method === "OPTIONS") return send(res, 204);
    if (url.pathname === "/__w1b") {
      if (url.searchParams.get("reset") === "1") { log.tickets = []; log.uploads = []; log.texts = []; log.invites = []; log.user = []; me = { email: USER.email, phone: "" }; }
      if (url.searchParams.get("noemail") === "1") me.email = "";
      if (url.searchParams.get("phone")) me.phone = url.searchParams.get("phone");
      return send(res, 200, log);
    }
    if (url.pathname === "/__cookie") return send(res, 200, { name: "sb-localhost-auth-token", value: `base64-${b64(SESSION)}` });
    // Phone codes
    if (url.pathname === "/auth/v1/otp" && req.method === "POST") {
      const phone = String(body.phone ?? "").replace(/\D/g, "");
      if (phone === "12025550199") return send(res, 429, { code: "over_sms_send_rate_limit", msg: "For security purposes, you can only request this after 30 seconds." });
      log.texts.push({ phone: `+${phone}`, create_user: body.create_user, data: body.data ?? {} });
      return send(res, 200, { message_id: `mock-${log.texts.length}` });
    }
    if (url.pathname === "/auth/v1/resend" && req.method === "POST") {
      log.texts.push({ phone: body.phone, resend: true });
      return send(res, 200, { message_id: `mock-${log.texts.length}` });
    }
    if (url.pathname === "/auth/v1/verify" && req.method === "POST") {
      if (body.token === "123456") {
        if (body.type === "phone_change") me.phone = String(body.phone ?? "").replace(/\D/g, "");
        return send(res, 200, { ...SESSION, user: { ...USER, email: me.email || undefined, phone: me.phone || USER.phone } });
      }
      return send(res, 403, { code: "otp_expired", msg: "Token has expired or is invalid" });
    }
    if (url.pathname === "/rest/v1/admins" && req.method === "GET") {
      const row = { user_id: USER.id };
      return send(res, 200, String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? row : [row]);
    }
    // Signed-in user, and adding a number / email to it
    if (url.pathname === "/auth/v1/user" && req.method === "GET") {
      return req.headers.authorization === `Bearer ${TOKEN}` ? send(res, 200, { ...USER, email: me.email || undefined, phone: me.phone }) : send(res, 401, { message: "not signed in" });
    }
    if (url.pathname === "/auth/v1/user" && req.method === "PUT") {
      if (body.phone) {
        const p = String(body.phone).replace(/\D/g, "");
        if (p === TAKEN) return send(res, 422, { code: "phone_exists", msg: "Phone number already registered by another user" });
        log.texts.push({ phone: `+${p}`, change: true });
        log.user.push({ phone: `+${p}` });
      }
      if (body.email) { log.user.push({ email: body.email }); }
      return send(res, 200, { ...USER, email: me.email || undefined, phone: me.phone });
    }
    // Tester feedback and admin list
    if (url.pathname === "/rest/v1/rpc/support_ticket_create") {
      const id = randomUUID();
      log.tickets.unshift({ ...SAMPLE, id, ticket_no: 100 + log.tickets.length, topic: body.p_topic, subject: body.p_subject, body: body.p_body,
        page_url: body.p_page_url, screenshot_path: body.p_screenshot_path, created_at: new Date().toISOString(), message_count: 1 });
      return send(res, 200, [{ id, ticket_no: 100 + log.tickets.length, due_at: new Date(Date.now() + 2 * 86_400_000).toISOString() }]);
    }
    if (url.pathname === "/rest/v1/rpc/admin_support_tickets") {
      const all = [...log.tickets.map(({ body: _b, screenshot_path: _s, ...t }) => t), SAMPLE];
      return send(res, 200, all.filter((t) => !body.p_status || t.status === body.p_status));
    }
    if (url.pathname.startsWith("/storage/v1/object/support/") && req.method === "POST") {
      const key = url.pathname.slice("/storage/v1/object/".length);
      log.uploads.push({ key, bytes: raw.length, type: req.headers["content-type"] });
      return send(res, 200, { Id: randomUUID(), Key: key });
    }
    // Phone invites (sampleInviteCode)
    if (url.pathname === "/rest/v1/rpc/invite_status") return send(res, 200, ["sampleInviteCode", "phoneInviteCode"].includes(body.p_code) ? "ok" : body.p_code === "usedInviteCode" ? "used" : "unknown");
    if (url.pathname === "/rest/v1/rpc/invite_preview") return send(res, 200, ["sampleInviteCode", "phoneInviteCode"].includes(body.p_code) ? [{ status: "ok", inviter_name: null, note: null, team_page: null, phone: null }] : []);
    if (url.pathname === "/rest/v1/rpc/invite_open") return send(res, 200, ["sampleInviteCode", "phoneInviteCode"].includes(body.p_code) ? "ok" : body.p_code === "usedInviteCode" ? "used" : "unknown");
    if (url.pathname === "/rest/v1/rpc/invite_phone_hint") return send(res, 200, body.p_code === "phoneInviteCode" ? "23" : null);
    if (url.pathname === "/rest/v1/rpc/invite_phone_resume_ok") return send(res, 200, body.p_code === "usedInviteCode" && body.p_phone === "+15125550123");
    if (url.pathname === "/rest/v1/rpc/create_phone_invite") {
      const d = String(body.p_phone).replace(/\D/g, "");
      if (d === "14065550000") return send(res, 400, { message: "HG_BAD_PHONE" });
      if (d === "14065550199") return send(res, 400, { message: "HG_INVITE_LIMIT: 25 invites a day; try again tomorrow" });
      if (d === TAKEN) return send(res, 400, { message: "HG_ALREADY_MEMBER" });
      const row = { id: randomUUID(), code: "phoneInviteCode", expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString() };
      log.invites.push({ phone: body.p_phone, label: body.p_label, channel: body.p_channel, ...row });
      return send(res, 200, [row]);
    }
    if (url.pathname === "/rest/v1/rpc/my_invites" && log.invites.length) {
      return send(res, 200, log.invites.map((i) => ({ id: i.id, email: i.phone, label: i.label, channel: i.channel, created_at: new Date().toISOString(), sent_at: null, opened_at: null, used_at: null, status: "ok" })));
    }
    if (url.pathname === "/rest/v1/rpc/invite_phone_ok") return send(res, 200, ["sampleInviteCode", "phoneInviteCode"].includes(body.p_code) && body.p_phone === "+15125550123");
    forward(req, res, raw);
  });
}).listen(PORT, () => console.log(`mock w1b on :${PORT} -> ${UPSTREAM}`));
