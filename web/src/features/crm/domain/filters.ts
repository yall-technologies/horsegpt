import { isStage } from "./stages";

/** Asks the database for the people taken off the list. They are kept and can be put back. */
export const OFF = "off";

export type ListQuery = { page?: string; q?: string; stage?: string; tag?: string; due?: string; n?: string };
export type Filters = { q: string; stage: string | null; tag: string | null; due: boolean; n: number };

export const readFilters = (query: ListQuery): Filters => ({
  q: query.q?.trim() ?? "", stage: isStage(query.stage) || query.stage === OFF ? query.stage : null, tag: query.tag || null,
  due: query.due === "1", n: Math.max(1, Math.floor(Number(query.n)) || 1),
});

/** The list's address with these filters. Changing a filter starts again at the first screen. */
export function listHref(page: string, f: Filters, change: Partial<Filters> = {}): string {
  const to = { ...f, n: 1, ...change };
  const q = new URLSearchParams({ page });
  if (to.q) q.set("q", to.q);
  if (to.stage) q.set("stage", to.stage);
  if (to.tag) q.set("tag", to.tag);
  if (to.due) q.set("due", "1");
  if (to.n > 1) q.set("n", String(to.n));
  return `/crm?${q}`;
}
