// Turning web pages the AI searched into events for staff to check. A row without its page's own words behind it is dropped.
export type Page = { title: string; url: string; text: string };
export type FindRow = {
  name: string; kind: string; starts_on: string; ends_on: string | null; venue: string | null; city: string | null; state: string; disciplines: string[];
  added_money_cents: number; producer: string | null; enter_how: string | null; url: string; source_title: string; quote: string; confidence: number;
};
const PAGES_MAX = 8, TEXT_MAX = 2500, TITLE_MAX = 200, QUOTE_MIN = 8, QUOTE_MAX = 500, YEARS_AHEAD = 1;
const CENTS = 100, MONEY_MAX = 100_000_000;
const EVENTISH = /\b(rodeos?|horse shows?|barrel rac\w*|futurit(?:y|ies)|derby|jackpots?|team roping|cutting|reining|penning|sorting|clinics?|prize list|entries (?:open|close|due)|entry (?:form|fee|deadline)|added money|gymkhana|dressage|hunter jumper)\b/i;
const DAY = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}\b|\b\d{1,2}\/\d{1,2}\b|\b\d{4}-\d{2}-\d{2}\b/i;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Pages worth reading for coming events: horse event words, a day, and this year or the next. */
export function eventPages(pages: Page[], today: string): Page[] {
  const year = Number(today.slice(0, "2027".length));
  const years = [year, year + YEARS_AHEAD].map(String);
  return pages.filter((p) => { const t = `${p.title} ${p.text}`; return EVENTISH.test(t) && DAY.test(t) && years.some((y) => t.includes(y)); }).slice(0, PAGES_MAX);
}
export const pagesPrompt = (pages: Page[]) => pages.map((p, i) => `[${i + 1}] ${p.title}\n${p.text.slice(0, TEXT_MAX)}`).join("\n\n");

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const isDay = (v: unknown): v is string => typeof v === "string" && YMD.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

/** What the AI said, checked against the page it named. The quote must really be on that page. */
export function findRows(events: unknown, pages: Page[]): FindRow[] {
  if (!Array.isArray(events)) return [];
  return events.flatMap((x: unknown): FindRow[] => {
    if (typeof x !== "object" || x === null) return [];
    const e = x as Record<string, unknown>;
    const page = pages[Number(e.page) - 1], name = words(e.name), quote = words(e.quote), state = words(e.state);
    if (!page || !name || !quote || !state || !isDay(e.starts_on)) return [];
    const said = plain(quote);
    if (said.length < QUOTE_MIN || !plain(`${page.title} ${page.text.slice(0, TEXT_MAX)}`).includes(said)) return [];
    const dollars = Number(e.added_money_dollars);
    return [{
      name, kind: words(e.kind) ?? "other", starts_on: e.starts_on, ends_on: isDay(e.ends_on) ? e.ends_on : null, venue: words(e.venue), city: words(e.city), state: state.toUpperCase(),
      disciplines: Array.isArray(e.disciplines) ? e.disciplines.filter((d): d is string => typeof d === "string") : [],
      added_money_cents: dollars > 0 && dollars <= MONEY_MAX ? Math.round(dollars * CENTS) : 0, producer: words(e.producer), enter_how: words(e.enter_how),
      url: page.url, source_title: page.title.slice(0, TITLE_MAX), quote: quote.slice(0, QUOTE_MAX), confidence: Math.round(Number(e.confidence)) || 0,
    }];
  });
}
