// What counts as news for one follow, and the summary of all of them together.
export type News = { key: string; words: string; href: string; on: string | null; paid?: boolean; won?: boolean };
export const TELL = { all: "Every run", paid: "Only runs that got a check", won: "Only wins" } as const;
export type Tell = keyof typeof TELL;
export const readTell = (v: string): Tell | null => (Object.hasOwn(TELL, v) ? (v as Tell) : null);

/** Shows, places and boards have no checks or wins of their own, so all of their news counts. */
export const newsFor = (news: News[], tell: Tell) => news.filter((n) => tell === "all" || n.paid === undefined || (tell === "paid" ? n.paid : n.won));

type Followed = { name: string; quiet: boolean; news: News[] };
export type BriefLine = { name: string; words: string; href: string; on: string };
const DAY_END = 10;
/** Everything since that day, the newest first. A follow whose scores are hidden stays out of it. */
export function briefOf(all: Followed[], since: string, today: string, most: number): BriefLine[] {
  return all.filter((f) => !f.quiet)
    .flatMap((f) => f.news.flatMap((n) => { const on = n.on?.slice(0, DAY_END); return on && on >= since && on <= today ? [{ name: f.name, words: n.words, href: n.href, on }] : []; }))
    .sort((a, b) => b.on.localeCompare(a.on) || a.name.localeCompare(b.name)).slice(0, most);
}
