// Test-only stand-in for the Supabase API (sign-in, the data API and file storage) on top of a REAL Postgres
// that has every migration in supabase/migrations applied. For machines that can't run `supabase start`
// (no Docker, or Docker can't pull the Supabase images). The click-through tests then run against the real
// tables, functions and row security, just without Supabase's own servers. Never used in production.
//
// It speaks the small part of each API the app uses:
//   /auth/v1      sign up, sign in with password, refresh, get / update the user, sign out, password reset (no email)
//   /rest/v1      tables and views (select with embeds and counts, filters, order, limit/offset, insert, update,
//                 upsert, delete) and functions (/rpc/name), run as the caller's role with their sign-in claims,
//                 so row security and grants apply exactly as in Supabase
//   /storage/v1   upload, download, signed links, remove (checked against the storage.objects policies)
//
//   LOCAL_DB_URL=postgresql://postgres@127.0.0.1:55433/horsegpt_e2e node scripts/local-stack.mjs --reset
//   then NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-anon-key
//   and TEST_DATABASE_URL=<LOCAL_DB_URL> for the tests' direct database steps.
//
// --reset drops and re-creates the database, applies supabase/test/auth_stub.sql plus a few auth columns,
// every migration, and the test seed (supabase/seed/e2e_seed.sql). The service key is "local-service-key".
import http from "node:http";
import { fileURLToPath } from "node:url";
import { DB_URL, PORT, ANON_KEY, SERVICE_KEY } from "./local-stack/config.mjs";
import { send } from "./local-stack/send.mjs";
import { ApiError } from "./local-stack/errors.mjs";
import { resetDatabase } from "./local-stack/database.mjs";
import { pgError, rest } from "./local-stack/rest.mjs";
import { auth } from "./local-stack/auth.mjs";
import { storage } from "./local-stack/storage.mjs";
import { callerOf } from "./local-stack/db-access.mjs";

export function startServer(port = PORT) {
  const LONGEST_ADDRESS = 8000;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, "http://localhost");
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    res.setHeader("access-control-allow-methods", "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS");
    res.setHeader("access-control-expose-headers", "content-range");
    if (req.method === "OPTIONS") return send(res, 204, null);
    // The real front door (Kong) refuses a longer address, so a read that only works here fails here too.
    if (req.url.length > LONGEST_ADDRESS) return send(res, 414, { message: "Request-URI Too Large" });
    try {
      if (url.pathname.startsWith("/rest/v1")) return await rest(req, res, url, body);
      if (url.pathname.startsWith("/auth/v1")) return await auth(req, res, url, body);
      if (url.pathname.startsWith("/storage/v1")) return await storage(req, res, url, body);
      if (url.pathname === "/health") return send(res, 200, { ok: true });
      throw new ApiError(404, "not_found", "not found");
    } catch (e) {
      const err = pgError(e, callerOf(req));
      if (process.env.LOCAL_STACK_LOG) console.error(`[local-stack] ${req.method} ${url.pathname}${url.search} -> ${err.status} ${err.code} ${err.message}${body.length && body.length < 400 ? ` body=${body}` : ""}`);
      if (e.grant) return send(res, 400, { error: "invalid_grant", error_description: err.message, code: err.status, error_code: err.code, msg: err.message });
      if (e.auth) return send(res, err.status, { code: err.status, error_code: err.code, msg: err.message });
      if (url.pathname.startsWith("/storage/v1")) return send(res, err.status, { statusCode: String(err.status), error: err.code, message: err.message });
      return send(res, err.status ?? 400, { code: err.code, details: err.details ?? null, hint: err.hint ?? null, message: err.message });
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--reset")) {
    await resetDatabase();
    console.log(`[local-stack] database ready: ${DB_URL.replace(/\/\/[^@]*@/, "//")}`);
  }
  if (!process.argv.includes("--reset-only")) {
    await startServer();
    console.log(`[local-stack] Supabase API stand-in on http://127.0.0.1:${PORT} (anon key ${ANON_KEY}, service key ${SERVICE_KEY})`);
  }
}