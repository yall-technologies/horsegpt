// What the member can put in a lender packet. The choice sits in the address: ?pick=1&part=own&part=months
export const PACKET_PARTS = { list: "What you own and owe, line by line", year: "Money in and out, last twelve months", bills: "Bills that repeat" } as const;
export type PacketPart = keyof typeof PACKET_PARTS;

/** Everything until the member has picked; then only what is ticked. */
export function pickedParts(pick: string | undefined, part: string | string[] | undefined): Set<PacketPart> {
  const all = Object.keys(PACKET_PARTS) as PacketPart[];
  if (!pick) return new Set(all);
  const asked = [part ?? []].flat();
  return new Set(all.filter((k) => asked.includes(k)));
}
