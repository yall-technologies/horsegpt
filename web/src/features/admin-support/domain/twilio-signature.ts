import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** The text Twilio signs for a form: the address, then every field name and value, sorted by name. */
const signed = (url: string, fields: Record<string, string>) =>
  Object.keys(fields).sort().reduce((text, name) => text + name + fields[name], url);

/**
 * True only when Twilio sent this. Forms are signed with their fields. JSON (Twilio's event stream) is signed by
 * address alone, and the address then carries a fingerprint of the body, which must match too.
 */
export function twilioSigned(call: { url: string; body: string; json: boolean; signature: string | null; token: string }): boolean {
  if (!call.signature || !call.token) return false;
  const fields = call.json ? {} : Object.fromEntries(new URLSearchParams(call.body));
  const want = createHmac("sha1", call.token).update(signed(call.url, fields), "utf8").digest("base64");
  if (!same(want, call.signature)) return false;
  if (!call.json) return true;
  const print = new URL(call.url).searchParams.get("bodySHA256") ?? "";
  return same(createHash("sha256").update(call.body, "utf8").digest("hex"), print.toLowerCase());
}
