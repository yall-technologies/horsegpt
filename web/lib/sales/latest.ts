type Page = { limit?: number; offset?: number };
type Answer = { state: string; total: number };

/**
 * One page of the newest sales: this year's, or last year's while this year has none. A later page comes back empty both when
 * the year has no sales and when it is past the end, so it asks for the year's first row before choosing: every page is of one year.
 */
export async function newestYear<S extends Page, A extends Answer>(search: (s: S & { year: number }) => Promise<A>, year: number, s: S): Promise<A> {
  const now = await search({ ...s, year });
  if (now.state !== "ok" || now.total) return now;
  const first = s.offset ? await search({ ...s, year, limit: 1, offset: 0 }) : now;
  return first.state === "ok" && !first.total ? search({ ...s, year: year - 1 }) : now;
}
