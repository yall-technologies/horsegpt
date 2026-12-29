// Sign-in tokens (HS256 JWT), password hashing and the refresh-token table.
import { createHmac, timingSafeEqual, randomBytes, scryptSync } from "node:crypto";
import { SECRET } from "./config.mjs";

// ---------------------------------------------------------------- tokens and passwords
export const b64u = (b) => Buffer.from(b).toString("base64url");
export function signJwt(payload) {
  const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify(payload));
  return `${head}.${body}.${createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url")}`;
}
export function verifyJwt(token) {
  const [h, b, s] = String(token).split(".");
  if (!h || !b || !s) return null;
  const want = createHmac("sha256", SECRET).update(`${h}.${b}`).digest();
  const got = Buffer.from(s, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const p = JSON.parse(Buffer.from(b, "base64url").toString());
  return p.exp && p.exp * 1000 < Date.now() ? null : p;
}
export const hashPw = (pw) => { const salt = randomBytes(16); return `scrypt$${salt.toString("hex")}$${scryptSync(pw, salt, 32).toString("hex")}`; };
export const checkPw = (pw, stored) => {
  const [, salt, hash] = String(stored ?? "").split("$");
  if (!salt || !hash) return false;
  return timingSafeEqual(scryptSync(pw, Buffer.from(salt, "hex"), 32), Buffer.from(hash, "hex"));
};
export const refreshTokens = new Map(); // token -> { user, session_id }
