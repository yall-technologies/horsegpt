export const STATES: [string, string][] = [
  ["AL", "alabama"], ["AK", "alaska"], ["AZ", "arizona"], ["AR", "arkansas"], ["CA", "california"], ["CO", "colorado"], ["CT", "connecticut"],
  ["DE", "delaware"], ["FL", "florida"], ["GA", "georgia"], ["HI", "hawaii"], ["ID", "idaho"], ["IL", "illinois"], ["IN", "indiana"], ["IA", "iowa"],
  ["KS", "kansas"], ["KY", "kentucky"], ["LA", "louisiana"], ["ME", "maine"], ["MD", "maryland"], ["MA", "massachusetts"], ["MI", "michigan"],
  ["MN", "minnesota"], ["MS", "mississippi"], ["MO", "missouri"], ["MT", "montana"], ["NE", "nebraska"], ["NV", "nevada"], ["NH", "new hampshire"],
  ["NJ", "new jersey"], ["NM", "new mexico"], ["NY", "new york"], ["NC", "north carolina"], ["ND", "north dakota"], ["OH", "ohio"], ["OK", "oklahoma"],
  ["OR", "oregon"], ["PA", "pennsylvania"], ["RI", "rhode island"], ["SC", "south carolina"], ["SD", "south dakota"], ["TN", "tennessee"],
  ["TX", "texas"], ["UT", "utah"], ["VT", "vermont"], ["VA", "virginia"], ["WA", "washington"], ["WV", "west virginia"], ["WI", "wisconsin"], ["WY", "wyoming"],
];
// Two-letter codes that are also everyday words: only read as a state when typed in capitals.
export const AMBIGUOUS = new Set(["or", "me", "hi", "ok", "oh", "la", "in", "id", "al", "pa", "ma", "de", "co", "md", "mo", "ms", "ne", "nd", "sc", "va", "wa", "wi", "wy", "ct"]);

export const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
export const MONTH_RE = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

export const pad = (n: number) => String(n).padStart(2, "0");
export const clean = (s: string) => s.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
export const trimName = (s: string) => clean(s).replace(/^(?:the|my|our|a|an)\s+/i, "").replace(/[.,;:!?'"“”]+$/g, "").replace(/^["'“”]+/, "").trim();
export const cap = (s: string, n = 80) => s.slice(0, n);

// ---------- Dates ----------

export type Hit<T> = { value: T; start: number; end: number };

/** A date in a sentence as YYYY-MM-DD. With no year it is the most recent past date (today counts). */
export function parseDateWords(text: string, now: Date = new Date()): Hit<string> | null {
  const today = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
  const build = (y: number | null, m: number, d: number): string | null => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const make = (yy: number) => {
      const dt = new Date(Date.UTC(yy, m - 1, d));
      return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${yy}-${pad(m)}-${pad(d)}` : null;
    };
    if (y != null) return make(y);
    const thisYear = make(now.getUTCFullYear());
    if (thisYear && thisYear <= today) return thisYear;
    return make(now.getUTCFullYear() - 1) ?? make(now.getUTCFullYear() - 2);
  };
  const yr = (s: string | undefined) => (s ? (s.length === 2 ? 2000 + Number(s) : Number(s)) : null);
  const tries: { re: RegExp; to: (m: RegExpExecArray) => string | null }[] = [
    { re: /(?:\bon\s+)?\b(\d{4})-(\d{2})-(\d{2})\b/i, to: (m) => build(Number(m[1]), Number(m[2]), Number(m[3])) },
    { re: /(?:\bon\s+)?\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/i, to: (m) => build(yr(m[3]), Number(m[1]), Number(m[2])) },
    { re: new RegExp(`(?:\\bon\\s+)?\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "i"), to: (m) => build(yr(m[3]), (MONTHS[(m[1] ?? "").toLowerCase()] ?? 0), Number(m[2])) },
    { re: new RegExp(`(?:\\bon\\s+)?\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE})\\.?(?:,?\\s+(\\d{4}))?\\b`, "i"), to: (m) => build(yr(m[3]), (MONTHS[(m[2] ?? "").toLowerCase()] ?? 0), Number(m[1])) },
  ];
  for (const t of tries) {
    const m = t.re.exec(text);
    if (!m) continue;
    const value = t.to(m);
    if (value) return { value, start: m.index, end: m.index + m[0].length };
  }
  const rel = /\b(today|yesterday)\b/i.exec(text);
  if (rel) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((rel[1] ?? "").toLowerCase() === "yesterday" ? 1 : 0)));
    return { value: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, start: rel.index, end: rel.index + rel[0].length };
  }
  return null;
}

export function cutOut(text: string, h: { start: number; end: number } | null): string {
  return h ? clean(text.slice(0, h.start) + " " + text.slice(h.end)) : clean(text);
}

// ---------- Money ----------

export function money(num: string, k: string | undefined): number | null {
  const n = Number(num.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(k ? n * 1000 : n);
}

// A dollar amount typed with a $, a k, or a thousands comma (so "12" in "lot 12" never counts).
export const AMT = String.raw`\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k\b)?|\b(\d[\d,]*(?:\.\d+)?)\s*(k)\b|\b(\d{1,3}(?:,\d{3})+)\b|\b(\d{4,7})\b`;
export function amountFrom(m: RegExpMatchArray | RegExpExecArray, at = 1): number | null {
  const g = (i: number) => m[at + i] ?? "";
  if (g(0)) return money(g(0), g(1));
  if (g(2)) return money(g(2), g(3));
  if (g(4)) return money(g(4), undefined);
  if (g(5)) return money(g(5), undefined);
  return null;
}

/** Dollars from a bid sentence: "$8,000", "8k", "8000" (not the lot number). */
export function bidAmount(text: string): number | null {
  const noLot = text.replace(/\blots?\s*(?:#|no\.?|number)?\s*\d+/gi, " ");
  const m = new RegExp(AMT, "i").exec(noLot);
  if (!m) return null;
  const dollars = amountFrom(m);
  return dollars && dollars > 0 ? dollars * 100 : null;
}
