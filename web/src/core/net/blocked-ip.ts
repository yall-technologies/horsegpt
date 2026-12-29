// SSRF law (security invariant, never an admin switch): addresses a server-side fetch must never reach.
// Loopback, private, link-local (incl. cloud metadata 169.254.169.254), carrier NAT, multicast, reserved,
// and their IPv6 forms (an IPv4 address inside an IPv6 one, dotted or in hex, included).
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

const HEX = 16, GROUPS = 8, BYTE = 256, LEADING = 5;
const MAPPED = 0xffff, SIX_TO_FOUR = 0x2002, NAT64 = 0x64, NAT64_NEXT = 0xff9b, SPECIAL = 0x2001, DOCS = 0xdb8, LOCAL_FROM = 0xfe80, PRIVATE = 0xfc00, PRIVATE_MASK = 0xfe00;

/** All eight groups as numbers, however the address was shortened or written (::1, ::ffff:10.0.0.1, ::ffff:a00:1). */
function groupsOf(ip: string): number[] {
  const hex = ip.replace(/%.*$/, "").replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) => `${(a * BYTE + +b).toString(HEX)}:${(c * BYTE + +d).toString(HEX)}`);
  const [head = "", tail] = hex.split("::");
  const read = (part = "") => (part ? part.split(":").map((g) => parseInt(g, HEX)) : []);
  const front = read(head), back = read(tail);
  return [...front, ...Array<number>(GROUPS - front.length - back.length).fill(0), ...back];
}
const v4Of = (high = 0, low = 0) => [Math.floor(high / BYTE), high % BYTE, Math.floor(low / BYTE), low % BYTE].join(".");

function v6Blocked(ip: string): boolean {
  const g = groupsOf(ip.toLowerCase().replace(/^\[|\]$/g, ""));
  const [first = 0, second = 0, third = 0] = g;
  const [sixth = 0, high, low] = g.slice(LEADING);
  // An IPv4 address inside an IPv6 one follows the IPv4 rule: mapped, the older compatible form (:: and ::1 too), 6to4.
  if (g.slice(0, LEADING).every((n) => n === 0) && (sixth === 0 || sixth === MAPPED)) return v4Blocked(v4Of(high, low));
  if (first === SIX_TO_FOUR) return v4Blocked(v4Of(second, third));
  if (first === NAT64 && second === NAT64_NEXT) return true;
  if (first === SPECIAL && (second === DOCS || second === 0)) return true; // examples, and tunnels that hide an IPv4 address
  return (first & PRIVATE_MASK) === PRIVATE || first >= LOCAL_FROM;
}

/** True when the address is not a public internet address. Unknown text counts as blocked. */
export function isBlockedAddress(ip: string): boolean {
  const kind = isIP(ip.replace(/^\[|\]$/g, ""));
  if (kind === BARE_4) return v4Blocked(ip);
  if (kind === BARE_6) return v6Blocked(ip);
  return true;
}
