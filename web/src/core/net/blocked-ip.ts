// SSRF law (security invariant, never an admin switch): addresses a server-side fetch must never reach.
// Loopback, private, link-local (incl. cloud metadata 169.254.169.254), carrier NAT, multicast, reserved,
// and their IPv6 forms (incl. IPv4-mapped ::ffff:a.b.c.d).
import { isIP } from "node:net";

const V4_BLOCKS: ReadonlyArray<readonly [number, number, number]> = [
  // [first octet, lowest second octet, highest second octet]
  [0, 0, 255], [10, 0, 255], [127, 0, 255], [100, 64, 127], [169, 254, 254], [172, 16, 31], [192, 168, 168],
  [198, 18, 19], [224, 0, 255], [240, 0, 255], [255, 0, 255],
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
  if (kind === 4) return v4Blocked(ip);
  if (kind === 6) return v6Blocked(ip);
  return true;
}
