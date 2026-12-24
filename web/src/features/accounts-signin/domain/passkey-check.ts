// Checks a device's Face ID, Touch ID or passkey answer (WebAuthn). Pure, so the unit tests run it with real keys.
import { createHash, createPublicKey, timingSafeEqual, verify } from "node:crypto";

const ES256 = -7;
const RS256 = -257;
export const PASSKEY_ALGORITHMS = [ES256, RS256] as const;
const SITE_ID = "horsegpt.com";
const HASH_BYTES = 32;
const COUNTER_AT = 33;
const SHORTEST = 37;
const PERSON_CHECKED = 0x05; // someone was there (1) and the device checked who (4)

const raw = (v: string) => Buffer.from(v, "base64url");
const sha = (v: Buffer | string) => createHash("sha256").update(v).digest();

/** The name keys belong to: one key works on every horsegpt.com address. */
export const passkeySite = (host: string) => (host === SITE_ID || host.endsWith(`.${SITE_ID}`) ? SITE_ID : host.split(":")[0] ?? host);

const originOf = (host: string) => `${passkeySite(host) === "localhost" ? "http" : "https"}://${host}`;

export function clientDataOk(clientData: string, want: { type: "webauthn.create" | "webauthn.get"; challenge: string; host: string }): boolean {
  try {
    const got = JSON.parse(raw(clientData).toString("utf8")) as { type?: unknown; challenge?: unknown; origin?: unknown };
    return got.type === want.type && got.challenge === want.challenge && got.origin === originOf(want.host);
  } catch { return false; }
}

/** The device's use counter, or null unless the answer is for our site and the device checked the person, not just a tap. */
export function deviceCounter(authData: string, host: string): number | null {
  const buf = raw(authData);
  if (buf.length < SHORTEST || !timingSafeEqual(buf.subarray(0, HASH_BYTES), sha(passkeySite(host)))) return null;
  return ((buf[HASH_BYTES] ?? 0) & PERSON_CHECKED) === PERSON_CHECKED ? buf.readUInt32BE(COUNTER_AT) : null;
}

/** False when a counter went backwards, which means the key was copied. Devices that don't count always send 0. */
export const counterOk = (stored: number, now: number) => (stored === 0 && now === 0) || now > stored;

export function signatureOk(key: { public_key_spki: string }, answer: { authenticatorData: string; clientDataJSON: string; signature: string }): boolean {
  try {
    const signed = Buffer.concat([raw(answer.authenticatorData), sha(raw(answer.clientDataJSON))]);
    return verify("sha256", signed, createPublicKey({ key: raw(key.public_key_spki), format: "der", type: "spki" }), raw(answer.signature));
  } catch { return false; }
}
