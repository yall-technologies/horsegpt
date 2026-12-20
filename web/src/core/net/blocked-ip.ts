// SSRF law (security invariant, never an admin switch): addresses a server-side fetch must never reach.
// Loopback, private, link-local (incl. cloud metadata 169.254.169.254), carrier NAT, multicast, reserved,
// and their IPv6 forms (incl. IPv4-mapped ::ffff:a.b.c.d).
import { isIP } from "node:net";

const BARE_4 = 4;
const BARE_6 = 6;
const BARE_10 = 10;
const BARE_16 = 16;
const BARE_18 = 18;
const BARE_19 = 19;
const BARE_31 = 31;
const BARE_64 = 64;
const BARE_127 = 127;
const BARE_168 = 168;
const BARE_169 = 169;
const BARE_172 = 172;
const BARE_192 = 192;
const BARE_198 = 198;
const BARE_224 = 224;
const BARE_240 = 240;
const BARE_254 = 254;
const BARE_255 = 255;
const V4_BLOCKS: ReadonlyArray<readonly [number, number, number]> = [
  // [first octet, lowest second octet, highest second octet]
  [0, 0, BARE_255], [BARE_10, 0, BARE_255], [BARE_127, 0, BARE_255], [100, BARE_64, BARE_127], [BARE_169, BARE_254, BARE_254], [BARE_172, BARE_16, BARE_31], [BARE_192, BARE_168, BARE_168],
  [BARE_198, BARE_18, BARE_19], [BARE_224, 0, BARE_255], [BARE_240, 0, BARE_255], [BARE_255, 0, BARE_255],
];

function v4Blocked(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  if (a === undefined || b === undefined) return true;
  if (ip.startsWith("192.0.0.") || ip.startsWith("192.0.2.")) return true;
  return V4_BLOCKS.some(([first, lo, hi]) => a === first && b >= lo && b <= hi);
}

function v6Blocked(ip: string): boolean {
  const s = ip.toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped?.[1]) return v4Blocked(mapped[1]);
  if (s === "::" || s === "::1") return true;
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s) || s.startsWith("64:ff9b:") || s.startsWith("2001:db8:");
}

/** True when the address is not a public internet address. Unknown text counts as blocked. */
export function isBlockedAddress(ip: string): boolean {
  const kind = isIP(ip.replace(/^\[|\]$/g, ""));
  if (kind === BARE_4) return v4Blocked(ip);
  if (kind === BARE_6) return v6Blocked(ip);
  return true;
}
