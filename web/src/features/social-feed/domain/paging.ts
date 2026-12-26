const PLACE = /^\d{1,4}$/;
export type Page = { before: string | null; skip: number };

/** Reads ?before=<time> or ?skip=<places>; anything else is the first page. */
export function pageOf(q: { before?: string; skip?: string }): Page {
  return {
    before: q.before && !Number.isNaN(Date.parse(q.before)) ? q.before : null,
    skip: q.skip && PLACE.test(q.skip) ? Number(q.skip) : 0,
  };
}

/** The address of the next page, or null when this one wasn't full. */
export function nextPage(base: string, page: Page, got: number, size: number, ranked: boolean, lastAt: string | undefined): string | null {
  if (got < size || !lastAt) return null;
  const more = ranked ? `skip=${page.skip + got}` : `before=${encodeURIComponent(lastAt)}`;
  return `${base}${base.includes("?") ? "&" : "?"}${more}`;
}
