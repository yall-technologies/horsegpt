// Sign-in (GoTrue subset): sign-up, password and refresh grants, user get and update, sign-out, reset.
import { signJwt, refreshTokens, hashPw, checkPw, verifyJwt } from "./tokens.mjs";
import { randomUUID, randomBytes } from "node:crypto";
import { ApiError } from "./errors.mjs";
import { send } from "./send.mjs";
import { pool } from "./db-access.mjs";

// ---------------------------------------------------------------- sign-in (GoTrue subset)
export const userJson = (u) => ({
  id: u.id, aud: "authenticated", role: "authenticated", email: u.email, phone: u.phone ?? "", phone_confirmed_at: u.phone_confirmed_at ?? null,
  email_confirmed_at: u.email_confirmed_at, confirmed_at: u.email_confirmed_at, last_sign_in_at: u.last_sign_in_at,
  app_metadata: u.raw_app_meta_data ?? { provider: "email", providers: ["email"] }, user_metadata: u.raw_user_meta_data ?? {},
  identities: [], created_at: u.created_at, updated_at: u.updated_at, is_anonymous: false,
});
// Like the real service: one row per signed-in device, kept while its token is refreshed.
export async function openSession(u, agent) {
  const { id } = (await pool.query(`insert into auth.sessions (user_id, user_agent) values ($1, $2) returning id`, [u.id, agent ?? ""])).rows[0];
  return session(u, id);
}
export function session(u, session_id = randomUUID()) {
  const now = Math.floor(Date.now() / 1000);
  const access_token = signJwt({ sub: u.id, aud: "authenticated", role: "authenticated", email: u.email, phone: u.phone ?? "", iat: now, exp: now + 3600, session_id, aal: "aal1" });
  const refresh_token = randomBytes(16).toString("hex");
  refreshTokens.set(refresh_token, { user: u.id, session_id });
  return { access_token, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token, user: userJson(u) };
}
export const authError = (status, error_code, msg) => Object.assign(new ApiError(status, error_code, msg), { auth: true });
export async function auth(req, res, url, body) {
  const path = url.pathname.replace(/^\/auth\/v1/, "");
  const input = body && body.length ? JSON.parse(body.toString()) : {};
  const getUser = async (where, v) => (await pool.query(`select * from auth.users where ${where} = $1`, [v])).rows[0];
  if (path === "/settings") return send(res, 200, { external: { email: true }, disable_signup: false, mailer_autoconfirm: true });
  if (path === "/signup" && req.method === "POST") {
    const email = String(input.email ?? "").trim().toLowerCase();
    if (!email || !input.password) throw authError(400, "validation_failed", "Signup requires a valid password");
    if (String(input.password).length < 6) throw authError(422, "weak_password", "Password should be at least 6 characters.");
    if (await getUser("lower(email)", email)) throw authError(422, "user_already_exists", "User already registered");
    let u;
    try {
      u = (await pool.query(`insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at, last_sign_in_at)
        values ($1, $2, $3, now(), now()) returning *`, [email, hashPw(String(input.password)), input.data ?? {}])).rows[0];
    } catch (e) {
      console.error("[local-stack] sign-up refused by the database:", e.message);
      throw authError(500, "unexpected_failure", "Database error saving new user");
    }
    return send(res, 200, await openSession(u, req.headers["user-agent"]));
  }
  if (path === "/token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const u = await getUser("lower(email)", String(input.email ?? "").trim().toLowerCase());
      if (!u || !checkPw(String(input.password ?? ""), u.encrypted_password)) throw Object.assign(authError(400, "invalid_credentials", "Invalid login credentials"), { grant: true });
      await pool.query(`update auth.users set last_sign_in_at = now() where id = $1`, [u.id]);
      return send(res, 200, await openSession(u, req.headers["user-agent"]));
    }
    if (grant === "refresh_token") {
      const held = refreshTokens.get(input.refresh_token);
      const kept = held && (await pool.query(`update auth.sessions set updated_at = now(), user_agent = $2 where id = $1`, [held.session_id, req.headers["user-agent"] ?? ""])).rowCount;
      if (!kept) throw authError(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      refreshTokens.delete(input.refresh_token);
      return send(res, 200, session(await getUser("id", held.user), held.session_id));
    }
    throw authError(400, "validation_failed", "unsupported grant_type");
  }
  const claims = verifyJwt(/^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "");
  if (path === "/user") {
    if (!claims?.sub) throw authError(403, "bad_jwt", "invalid JWT: unable to parse or verify signature");
    let u = await getUser("id", claims.sub);
    if (!u) throw authError(403, "user_not_found", "User from sub claim in JWT does not exist");
    if (req.method === "PUT") {
      if (input.password) await pool.query(`update auth.users set encrypted_password = $2, updated_at = now() where id = $1`, [u.id, hashPw(String(input.password))]);
      if (input.email) {
        const email = String(input.email).trim().toLowerCase();
        if (await getUser("lower(email)", email)) throw authError(422, "email_exists", "A user with this email address has already been registered");
        await pool.query(`update auth.users set email = $2, updated_at = now() where id = $1`, [u.id, email]);
      }
      if (input.data) await pool.query(`update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}') || $2::jsonb where id = $1`, [u.id, JSON.stringify(input.data)]);
      u = await getUser("id", claims.sub);
    }
    return send(res, 200, userJson(u));
  }
  if (path === "/logout" && claims?.sub) {
    const scope = url.searchParams.get("scope") ?? "global";
    const only = scope === "local" ? "and id = $2" : scope === "others" ? "and id <> $2" : "and $2::uuid is not null";
    await pool.query(`delete from auth.sessions where user_id = $1 ${only}`, [claims.sub, claims.session_id]);
  }
  if (path === "/logout") return send(res, 204, null);
  if (path === "/recover" || path === "/otp" || path === "/resend") return send(res, 200, {});
  throw authError(404, "not_found", `not supported here: ${path}`);
}
