export type PickKind = "care" | "cost" | "paper";
export type Pick = { kind: PickKind; ref: string; day: string | null; title: string; amountCents: number | null };
export type PacketItem = Pick & { words: string | null; path?: string | null };
export const PICK_KINDS: readonly PickKind[] = ["care", "cost", "paper"];
export const PICK_TITLES: Record<PickKind, string> = { care: "Vet and care records", cost: "Costs", paper: "Papers and photos" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "care:uuid" from a ticked box. Anything else is dropped. */
export function picksIn(values: readonly string[]): { kind: PickKind; ref: string }[] {
  return [...new Set(values)].flatMap((v) => {
    const [kind = "", ref = ""] = v.split(":");
    const known = PICK_KINDS.find((k) => k === kind);
    return known && UUID.test(ref) ? [{ kind: known, ref }] : [];
  });
}
/** What the costs in a packet come to. */
export const costTotal = (items: readonly { kind: PickKind; amountCents: number | null }[]): number =>
  items.reduce((n, i) => n + (i.kind === "cost" ? i.amountCents ?? 0 : 0), 0);
