export type WatchPageRow = { id: string; url: string; last_status: number | null; last_checked: string | null; last_changed: string | null };

const NOT_FOUND: readonly number[] = [404, 410];

/** What the last look at one rule page came to. */
export function lookWords(r: WatchPageRow): string {
  if (!r.last_checked) return "Never looked at";
  if (r.last_status !== null && NOT_FOUND.includes(r.last_status)) return "The page is gone";
  return r.last_status !== null && r.last_status < 400 ? "Read" : "Couldn't be read";
}

/** The check notes on the page when it saw a change. A line about a page with no such note was typed in, not found. */
export function foundByLook(url: string | null, pages: readonly WatchPageRow[]): boolean {
  const page = pages.find((p) => p.url === url);
  return Boolean(page?.last_changed) || NOT_FOUND.includes(page?.last_status ?? 0);
}
