// SSRF law (security invariant, never an admin switch): addresses a server-side fetch must never reach.
// IPv4: loopback, private, link-local (incl. cloud metadata 169.254.169.254), carrier NAT, multicast, test and reserved ranges.
// IPv6: only the public block 2000::/3 may be reached, less its own reserved and tunnel ranges. An IPv4 address written
// as IPv6 (::ffff:7f00:1, 0:0:0:0:0:ffff:127.0.0.1) is judged as the IPv4 address it is.
import { isIP } from "node:net";

const V4 = 4, V6 = 6, BYTE_BITS = 8, HEX = 16, GROUPS = 8;

/** Range start and how many leading bits count. */
const V4_BLOCKS: ReadonlyArray<readonly [string, number]> = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
/** Inside 2000::/3 and still not the public internet: Teredo and other protocol ranges, 6to4, and the two example ranges. */
const V6_BLOCKS: ReadonlyArray<readonly [string, number]> = [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]];
const PUBLIC_V6 = ["2000::", 3] as const;
const MAPPED_V4 = ["::ffff:0:0", 96] as const;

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
const within = (address: string, start: string, length: number): boolean => address.startsWith(start.slice(0, length));

const v4Blocked = (address: string): boolean => V4_BLOCKS.some(([start, n]) => within(address, bits(v4Bytes(start)), n));

function v6Blocked(address: string): boolean {
  const inside = ([start, n]: readonly [string, number]) => within(address, bits(v6Bytes(start)), n);
  if (inside(MAPPED_V4)) return v4Blocked(address.slice(MAPPED_V4[1]));
  return !inside(PUBLIC_V6) || V6_BLOCKS.some(inside);
}

/** True when the address is not a public internet address. Unknown text counts as blocked. */
export function isBlockedAddress(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, ""), kind = isIP(bare);
  if (kind === V4) return v4Blocked(bits(v4Bytes(bare)));
  if (kind === V6 && !bare.includes("%")) return v6Blocked(bits(v6Bytes(bare)));
  return true;
}
