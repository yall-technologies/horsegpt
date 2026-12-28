// SSRF law (security invariant, never an admin switch): addresses a server-side fetch must never reach.
// IPv4: loopback, private, link-local (incl. cloud metadata 169.254.169.254), carrier NAT, multicast, test and reserved ranges.
// IPv6: only the public block 2000::/3 may be reached, less its own reserved and tunnel ranges. An IPv4 address written
// as IPv6 (::ffff:7f00:1, 0:0:0:0:0:ffff:127.0.0.1) is judged as the IPv4 address it is.
import { isIP } from "node:net";

const V4 = 4, V6 = 6, BYTE_BITS = 8, HEX = 16, GROUPS = 8;

/** Each range as its first address and how many leading bits count. */
const V4_BLOCKS = [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
  "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15",
  "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4",
];
/** Inside 2000::/3 and still not the public internet: Teredo and other protocol ranges, 6to4, and the two example ranges. */
const V6_BLOCKS = ["2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20"];
const PUBLIC_V6 = "2000::/3", MAPPED_V4 = "::ffff:0:0/96";

const v4Bytes = (ip: string): number[] => ip.split(".").map(Number);
const pair = (group: number): number[] => [group >> BYTE_BITS, group % (1 << BYTE_BITS)];

/** The 16 bytes of any way of writing an IPv6 address. */
function v6Bytes(ip: string): number[] {
  const side = (part: string | undefined): number[] =>
    (part ? part.split(":") : []).flatMap((g) => (g.includes(".") ? v4Bytes(g) : pair(parseInt(g, HEX))));
  const [head, tail] = ip.split("::"), front = side(head), back = side(tail);
  return [...front, ...Array<number>(GROUPS * 2 - front.length - back.length).fill(0), ...back];
}

const bits = (bytes: readonly number[]): string => bytes.map((b) => b.toString(2).padStart(BYTE_BITS, "0")).join("");
/** The leading bits every address of a range shares. */
function sharedBits(range: string, bytesOf: (ip: string) => number[]): string {
  const [start = "", length] = range.split("/");
  return bits(bytesOf(start)).slice(0, Number(length));
}

const v4Blocked = (address: string): boolean => V4_BLOCKS.some((range) => address.startsWith(sharedBits(range, v4Bytes)));

function v6Blocked(address: string): boolean {
  const inside = (range: string) => address.startsWith(sharedBits(range, v6Bytes));
  if (inside(MAPPED_V4)) return v4Blocked(address.slice(sharedBits(MAPPED_V4, v6Bytes).length));
  return !inside(PUBLIC_V6) || V6_BLOCKS.some(inside);
}

/** True when the address is not a public internet address. Unknown text counts as blocked. */
export function isBlockedAddress(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, ""), kind = isIP(bare);
  if (kind === V4) return v4Blocked(bits(v4Bytes(bare)));
  if (kind === V6 && !bare.includes("%")) return v6Blocked(bits(v6Bytes(bare)));
  return true;
}
