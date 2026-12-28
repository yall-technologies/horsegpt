import type { Ready } from "../domain/ready";
import type { Animal } from "../domain/types";
import { isHere, kindOf, matches, statusOf } from "../domain/words";

// The board's search and filters, read from the address and applied to the animals.
export type BoardQuery = { q: string; herd: string; status: string; kind: string; ready: "" | "1" | "rest" | "hold"; all: boolean; more: number; deleted: boolean };
export type BoardRow = { animal: Animal; ready: Ready; herdIds: string[]; herdNames: string[] };

export function readQuery(sp: Record<string, string | string[] | undefined>): BoardQuery {
  const one = (k: string) => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""; };
  const ready = one("ready"), more = Number(one("more"));
  return {
    q: one("q"), herd: one("herd"), status: one("status"), kind: one("kind"), ready: ready === "1" || ready === "rest" || ready === "hold" ? ready : "",
    all: one("show") === "all", more: Number.isInteger(more) && more > 0 ? more : 0, deleted: Boolean(one("deleted")),
  };
}
export function stockHref(query: BoardQuery, change: Partial<BoardQuery>): string {
  const n = { ...query, ...change }, p = new URLSearchParams();
  for (const k of ["q", "herd", "kind", "status", "ready"] as const) if (n[k]) p.set(k, n[k]);
  if (n.all) p.set("show", "all");
  if (n.more) p.set("more", String(n.more));
  const s = p.toString();
  return s ? `/stock?${s}` : "/stock";
}
export const needsRest = (r: Ready) => r.warnings.some((w) => w.level !== "near");
export const isReady = (r: Ready) => r.can && !r.holdUntil;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The rows to show, and how many sold or gone ones are left out. A picked status shows them whatever they are. */
export function filterRows(rows: BoardRow[], query: BoardQuery): { shown: BoardRow[]; gone: number } {
  const found = rows.filter(({ animal, ready, herdIds }) => matches(animal, query.q)
    && (!query.herd || herdIds.includes(query.herd))
    && (!query.kind || same(kindOf(animal), query.kind))
    && (!query.status || same(statusOf(animal), query.status))
    && (query.ready !== "1" || isReady(ready))
    && (query.ready !== "rest" || needsRest(ready))
    && (query.ready !== "hold" || Boolean(ready.holdUntil)));
  if (query.status) return { shown: found, gone: 0 };
  const here = found.filter((r) => isHere(r.animal));
  return { shown: query.all ? found : here, gone: found.length - here.length };
}
