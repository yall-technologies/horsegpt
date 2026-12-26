import type { Block, Entry, FieldBlock } from "./blocks";

type Total = Extract<Block, { type: "total" }>;

const CENTS = 100;
const round = (n: number) => Math.round(n * CENTS) / CENTS;

/** One total over the member's own entries. Entries with no number are left out. Null means nothing to add up yet. */
export function totalOf(how: Total["how"], field: string | undefined, entries: readonly Entry[]): number | null {
  if (how === "count" && !field) return entries.length || null;
  const found = entries.flatMap((e) => {
    const v = field ? e.data[field] : undefined;
    return typeof v === "number" && Number.isFinite(v) ? [{ v, at: Date.parse(e.created_at) }] : [];
  });
  if (!found.length) return null;
  if (how === "count") return found.length;
  if (how === "latest") return found.reduce((a, b) => (b.at > a.at ? b : a)).v;
  const sum = found.reduce((n, x) => n + x.v, 0);
  return round(how === "sum" ? sum : sum / found.length);
}

/** The total as shown: money with a dollar sign, a number with its unit. */
export function totalText(block: Total, blocks: readonly Block[], entries: readonly Entry[]): string {
  const value = totalOf(block.how, block.field, entries);
  if (value === null) return "Nothing yet";
  if (block.how === "count") return value.toLocaleString("en-US");
  const box = blocks.find((b): b is FieldBlock => b.type === "field" && b.key === block.field);
  if (box?.kind === "money") return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return [value.toLocaleString("en-US"), box?.unit?.trim()].filter(Boolean).join(" ");
}
