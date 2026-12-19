// One sentence in, one next step out. Turns "heel horses under $15,000 in Texas" or "bred Dobe to Sample Rusty Drifter on April 12"
// into the screen that finishes the job, pre-filled, so the member needs one more tap. Pure TypeScript with no path aliases,
// so node --test can load it (tests/unit/market-intent.test.mjs). No guessing about money: a bid or a price is only read
// when the member typed one.
import { EMPTY_FILTERS, KINDS, marketHref, SEXES, type Filters, type Kind } from "./core.ts";

export type Intent =
  | { flow: "browse"; filters: Filters }
  | { flow: "bid"; lot: number | null; amountCents: number | null }
  | { flow: "nominate"; horse: string; program: string | null }
  | { flow: "sell"; horse: string | null }
  | { flow: "breeding"; mare: string | null; stallion: string | null; date: string | null }
  | { flow: "stallion"; mare: string | null }
  | { flow: "research"; name: string };

export type IntentAction = { label: string; href: string };

const STATES: [string, string][] = [
  ["AL", "alabama"], ["AK", "alaska"], ["AZ", "arizona"], ["AR", "arkansas"], ["CA", "california"], ["CO", "colorado"], ["CT", "connecticut"],
  ["DE", "delaware"], ["FL", "florida"], ["GA", "georgia"], ["HI", "hawaii"], ["ID", "idaho"], ["IL", "illinois"], ["IN", "indiana"], ["IA", "iowa"],
  ["KS", "kansas"], ["KY", "kentucky"], ["LA", "louisiana"], ["ME", "maine"], ["MD", "maryland"], ["MA", "massachusetts"], ["MI", "michigan"],
  ["MN", "minnesota"], ["MS", "mississippi"], ["MO", "missouri"], ["MT", "montana"], ["NE", "nebraska"], ["NV", "nevada"], ["NH", "new hampshire"],
  ["NJ", "new jersey"], ["NM", "new mexico"], ["NY", "new york"], ["NC", "north carolina"], ["ND", "north dakota"], ["OH", "ohio"], ["OK", "oklahoma"],
  ["OR", "oregon"], ["PA", "pennsylvania"], ["RI", "rhode island"], ["SC", "south carolina"], ["SD", "south dakota"], ["TN", "tennessee"],
  ["TX", "texas"], ["UT", "utah"], ["VT", "vermont"], ["VA", "virginia"], ["WA", "washington"], ["WV", "west virginia"], ["WI", "wisconsin"], ["WY", "wyoming"],
];
// Two-letter codes that are also everyday words: only read as a state when typed in capitals.
const AMBIGUOUS = new Set(["or", "me", "hi", "ok", "oh", "la", "in", "id", "al", "pa", "ma", "de", "co", "md", "mo", "ms", "ne", "nd", "sc", "va", "wa", "wi", "wy", "ct"]);

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_RE = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

const pad = (n: number) => String(n).padStart(2, "0");
const clean = (s: string) => s.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
const trimName = (s: string) => clean(s).replace(/^(?:the|my|our|a|an)\s+/i, "").replace(/[.,;:!?'"“”]+$/g, "").replace(/^["'“”]+/, "").trim();
const cap = (s: string, n = 80) => s.slice(0, n);

// ---------- Dates ----------

type Hit<T> = { value: T; start: number; end: number };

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

function cutOut(text: string, h: { start: number; end: number } | null): string {
  return h ? clean(text.slice(0, h.start) + " " + text.slice(h.end)) : clean(text);
}

// ---------- Money ----------

function money(num: string, k: string | undefined): number | null {
  const n = Number(num.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(k ? n * 1000 : n);
}

// A dollar amount typed with a $, a k, or a thousands comma (so "12" in "lot 12" never counts).
const AMT = String.raw`\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k\b)?|\b(\d[\d,]*(?:\.\d+)?)\s*(k)\b|\b(\d{1,3}(?:,\d{3})+)\b|\b(\d{4,7})\b`;
function amountFrom(m: RegExpMatchArray | RegExpExecArray, at = 1): number | null {
  const g = (i: number) => m[at + i] ?? "";
  if (g(0)) return money(g(0), g(1));
  if (g(2)) return money(g(2), g(3));
  if (g(4)) return money(g(4), undefined);
  if (g(5)) return money(g(5), undefined);
  return null;
}

/** Dollars from a bid sentence: "$8,000", "8k", "8000" (not the lot number). */
function bidAmount(text: string): number | null {
  const noLot = text.replace(/\blots?\s*(?:#|no\.?|number)?\s*\d+/gi, " ");
  const m = new RegExp(AMT, "i").exec(noLot);
  if (!m) return null;
  const dollars = amountFrom(m);
  return dollars && dollars > 0 ? dollars * 100 : null;
}

// ---------- Browse ----------

const DISCIPLINE_WORDS: [RegExp, string][] = [
  [/\b(?:heel(?:er|ers|ing)?|head(?:er|ers|ing)?|team\s+rop(?:e|ing|er)s?|rop(?:e|ing|er)s?\s+horses?|rope|roping)\b/i, "Team roping"],
  [/\b(?:tie[- ]?down|calf\s+rop(?:e|ing))\b/i, "Tie-down roping"],
  [/\bbreakaway\b/i, "Breakaway roping"],
  [/\bbarrel(?:s)?(?:\s+rac(?:e|ing|er|ers))?\b/i, "Barrel racing"],
  [/\bpole\s+bending\b|\bpoles\b/i, "Pole bending"],
  [/\b(?:cutting|cutter|cutters)\b/i, "Cutting"],
  [/\breining\b/i, "Reining"],
  [/\branch\s+(?:horse|horses|work|versatility)\b/i, "Ranch"],
  [/\btrail\s+(?:horse|horses|riding|class)\b|\btrail\b(?!er)/i, "Trail"],
  [/\b(?:youth|kid(?:s)?[- ]?(?:safe|broke|horse)|beginner[- ]safe)\b/i, "Youth"],
];
const BREED_WORDS: [RegExp, string][] = [
  [/\b(?:quarter\s*horses?|aqha|qh)\b/i, "Quarter Horse"], [/\bpaints?\b|\bapha\b/i, "Paint"], [/\bappaloosas?\b/i, "Appaloosa"],
  [/\bthoroughbreds?\b/i, "Thoroughbred"], [/\bmustangs?\b/i, "Mustang"], [/\bgrade\s+horses?\b/i, "Grade"],
];
const SEX_WORDS: [RegExp, string][] = [
  [/\bmares?\b/i, "mare"], [/\bgeldings?\b/i, "gelding"], [/\bfill(?:y|ies)\b/i, "filly"], [/\bcolts?\b/i, "colt"], [/\bstallions?\b/i, "stallion"],
];

const HORSE_NOUN = /\b(?:horses?|ponies|pony|mares?|geldings?|stallions?|fill(?:y|ies)|colts?|foals?|yearlings?|prospects?|heelers?|headers?)\b/i;
const NON_HORSE: [RegExp, Kind][] = [
  [/\b(?:stallion|stud|breeding)\s+(?:service|services|fee)s?\b|\bat\s+stud\b/i, "stallion_service"],
  [/\btrailers?\b/i, "trailer"],
  [/\b(?:saddles?|tack|bridles?|headstalls?|halters?|saddle\s+pads?|blankets?|bits?|breast\s*collars?|cinch(?:es)?|spurs?|chaps)\b/i, "tack"],
  [/\b(?:panels?|feeders?|waterers?|round\s+pens?|arena\s+(?:drag|equipment)|equipment)\b/i, "equipment"],
  [/\b(?:acreage|horse\s+property|farms?|ranches?|barns?|land)\b(?=.*\bfor\s+sale\b)|\bhorse\s+property\b/i, "property"],
];
const BUY_SIGNAL = /\b(?:find|finding|show|search|searching|looking|look|want|need|buy|buying|shop|shopping|browse|get|got|any|available|listings?|ads?|for\s+sale|for\s+lease|to\s+lease|leasing|lease|rehome|rehoming|adopt|adoption|give\s+away|free)\b/i;
const STOP = new Set(("a an the for sale i me my we want need looking look find finding show search get any some under over below above than less more up to in near around from " +
  "with and of is are be please that has have good great nice horse horses mare mares gelding geldings stallion stallions filly fillies colt colts pony ponies old year years yr yrs " +
  "yo available listings listing ads ad buy buying browse shop shopping about at on or no not can you do does what who where how who anything something one ones " +
  "lease leasing rehome adopt adoption free sell selling price priced cheap under between service services stud fee").split(" "));

function readState(text: string): Hit<string> | null {
  const lower = text.toLowerCase();
  const names = [...STATES].sort((a, b) => b[1].length - a[1].length);
  for (const [code, name] of names) {
    const m = new RegExp(`\\b${name}\\b`, "i").exec(lower);
    if (m) return { value: code, start: m.index, end: m.index + name.length };
  }
  const re = /(?:\b(?:in|near|around|from|within)\s+|,\s*)([A-Za-z]{2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const tok = m[1] ?? "";
    const code = tok.toUpperCase();
    if (!STATES.some(([c]) => c === code)) continue;
    const upper = tok === code;
    if (!upper && AMBIGUOUS.has(tok.toLowerCase())) continue;
    if (upper || !AMBIGUOUS.has(tok.toLowerCase())) {
      const start = m.index + m[0].length - tok.length;
      return { value: code, start, end: start + tok.length };
    }
  }
  return null;
}

type Span = { start: number; end: number };

function readAge(text: string): { min: number | null; max: number | null; span: Span } | null {
  const U = String.raw`(?:years?|yrs?|yo|y\/o|year[- ]olds?)`;
  const range = new RegExp(String.raw`\b(\d{1,2})\s*(?:-|–|to|and)\s*(\d{1,2})\s*${U}(?:\s*old)?\b`, "i").exec(text);
  if (range) {
    const a = Number(range[1]), b = Number(range[2]);
    return { min: Math.min(a, b), max: Math.max(a, b), span: { start: range.index, end: range.index + range[0].length } };
  }
  const upper = new RegExp(String.raw`\b(?:under|younger\s+than|less\s+than|below|up\s+to|max(?:imum)?|no\s+older\s+than)\s+(\d{1,2})\s*(?:${U}(?:\s*old)?)?(?![\d,.]*\s*k\b)(?![\d,]{2,})\b`, "i").exec(text);
  if (upper && (/year|yr|yo|y\/o/i.test(upper[0]) || (Number(upper[1]) <= 30 && !/[$]/.test(text.slice(upper.index, upper.index + upper[0].length + 1))))) {
    return { min: null, max: Number(upper[1]), span: { start: upper.index, end: upper.index + upper[0].length } };
  }
  const lower = new RegExp(String.raw`\b(?:over|older\s+than|at\s+least|more\s+than|above|min(?:imum)?)\s+(\d{1,2})\s*${U}(?:\s*old)?\b`, "i").exec(text);
  if (lower) return { min: Number(lower[1]), max: null, span: { start: lower.index, end: lower.index + lower[0].length } };
  const plus = new RegExp(String.raw`\b(\d{1,2})\+\s*${U}\b`, "i").exec(text);
  if (plus) return { min: Number(plus[1]), max: null, span: { start: plus.index, end: plus.index + plus[0].length } };
  const exact = new RegExp(String.raw`\b(\d{1,2})[- ]?${U}(?:[- ]?old)?\b|\baged?\s+(\d{1,2})\b`, "i").exec(text);
  if (exact) {
    const n = Number(exact[1] ?? exact[2]);
    return { min: n, max: n, span: { start: exact.index, end: exact.index + exact[0].length } };
  }
  return null;
}

function readPrice(text: string): { min: number | null; max: number | null; span: Span } | null {
  const A = `(?:${AMT})`;
  const spanOf = (m: RegExpExecArray): Span => ({ start: m.index, end: m.index + m[0].length });
  // 5k-10k, $5,000 to $10,000, 5-10k
  const range = new RegExp(String.raw`(?:between\s+)?(${AMT})\s*(?:-|–|to|and)\s*(${AMT})`, "i").exec(text);
  if (range) {
    // groups: 1 whole first, 2..7 first parts, 8 whole second, 9..14 second parts
    const a = amountFrom(range, 2), b = amountFrom(range, 9);
    const aK = Boolean(range[3] || range[5]), bK = Boolean(range[10] || range[12]);
    if (a != null && b != null) {
      let lo = a, hi = b;
      if (bK && !aK && a < 1000 && a * 1000 <= b) lo = a * 1000;
      const real = (range[2] || range[3] || range[4] || range[5] || range[6]) && (range[9] || range[10] || range[11] || range[12] || range[13]);
      if (real || bK || aK) return { min: Math.min(lo, hi), max: Math.max(lo, hi), span: spanOf(range) };
    }
  }
  const upper = new RegExp(String.raw`(?:under|below|less\s+than|up\s+to|max(?:imum)?|no\s+more\s+than|at\s+most|not\s+over|cheaper\s+than|budget(?:\s+of)?|<)\s*(?:of\s+)?${A}`, "i").exec(text);
  if (upper) { const v = amountFrom(upper, upper[0].length ? firstGroup(upper) : 1); if (v != null) return { min: null, max: v, span: spanOf(upper) }; }
  const lower = new RegExp(String.raw`(?:over|above|more\s+than|at\s+least|min(?:imum)?|starting\s+at|>)\s*${A}`, "i").exec(text);
  if (lower) { const v = amountFrom(lower, firstGroup(lower)); if (v != null) return { min: v, max: null, span: spanOf(lower) }; }
  const bare = new RegExp(A, "i").exec(text);
  if (bare) { const v = amountFrom(bare, 1); if (v != null) return { min: null, max: v, span: spanOf(bare) }; }
  return null;
}
// The first capture group index of the amount pattern inside a larger match (the groups before it are none).
const firstGroup = (_m: RegExpExecArray) => 1;

function stripSpans(text: string, spans: (Span | null | undefined)[]): string {
  const list = spans.filter((s): s is Span => Boolean(s)).sort((a, b) => b.start - a.start);
  let out = text;
  for (const s of list) out = out.slice(0, s.start) + " " + out.slice(s.end);
  return clean(out);
}

function parseBrowse(sentence: string): Intent | null {
  const text = clean(sentence);
  const lower = text.toLowerCase();
  const f: Filters = { ...EMPTY_FILTERS };

  const age = readAge(text);
  const afterAge = stripSpans(text, [age?.span]);
  const price = readPrice(afterAge);
  const afterPrice = stripSpans(afterAge, [price?.span]);
  const st = readState(afterPrice);
  const rest = stripSpans(afterPrice, [st]);

  const wantsLease = /\b(?:lease|leasing|for\s+lease|half[- ]lease)\b/i.test(lower);
  const wantsShare = /\bshare\s+board\b|\bshare(?:d)?\s+(?:a\s+)?horse\b/i.test(lower);
  const wantsRehome = /\b(?:rehome|rehoming|adopt|adoption|give\s*away|free\s+horse)\b/i.test(lower);
  let kind: Kind | null = null;
  for (const [re, k] of NON_HORSE) if (re.test(lower)) { kind = k; break; }
  const horseish = HORSE_NOUN.test(lower);
  if (!kind || kind === "stallion_service") {
    if (kind !== "stallion_service") kind = wantsRehome ? "rehome" : wantsShare ? "horse_share" : wantsLease ? "horse_lease" : null;
  }
  const forSale = /\bfor\s+sale\b|\bto\s+buy\b|\bbuy(?:ing)?\b/i.test(lower);
  if (!kind && (horseish || forSale)) kind = "horse_sale";
  if (!kind) return null;
  const horseKind = kind === "horse_sale" || kind === "horse_lease" || kind === "horse_share" || kind === "rehome";
  f.kind = kind;

  if (horseKind || kind === "stallion_service") {
    for (const [re, v] of DISCIPLINE_WORDS) if (re.test(rest)) { f.discipline = v; break; }
    for (const [re, v] of BREED_WORDS) if (re.test(rest)) { f.breed = v; break; }
    if (kind !== "stallion_service") for (const [re, v] of SEX_WORDS) if (re.test(rest) && SEXES.some(([k]) => k === v)) { f.sex = v; break; }
    if (age) { f.minAge = age.min; f.maxAge = age.max; }
  }
  if (price) { f.minPrice = price.min; f.maxPrice = price.max; }
  if (st) f.state = st.value;

  const filterCount = [f.discipline, f.breed, f.sex, f.state].filter(Boolean).length + (price ? 1 : 0) + (age && horseKind ? 1 : 0);
  // Not a question about horses in general: needs a way of asking to buy or look, a price, or a place with a kind of horse.
  const signal = BUY_SIGNAL.test(lower) || Boolean(price) || Boolean(age && horseKind) || (Boolean(st) && filterCount > 1) || kind !== "horse_sale";
  if (!signal) return null;

  if (filterCount === 0 || !horseKind) {
    const words = rest.toLowerCase().replace(/[^a-z0-9' -]/g, " ").split(/\s+/).filter((w) => w.length > 2 && (!STOP.has(w) || (!horseKind && (NON_HORSE.some(([re]) => re.test(w))))));
    const q = cap(words.join(" "), 80);
    if (q && !(horseKind && words.every((w) => STOP.has(w)))) f.q = q;
  }
  return { flow: "browse", filters: f };
}

// ---------- The other flows ----------

function parseBid(text: string): Intent | null {
  if (!/\bbid(?:s|ding)?\b/i.test(text)) return null;
  const lot = /\blots?\s*(?:#|no\.?|number)?\s*(\d{1,4})\b/i.exec(text);
  const cents = bidAmount(text);
  if (!lot && cents == null) return null;
  return { flow: "bid", lot: lot ? Number(lot[1]) : null, amountCents: cents };
}

function parseNominate(text: string): Intent | null {
  const m = /\bnominat(?:e|ing|ion)\s+(.+)$/i.exec(text);
  if (!m) return null;
  let rest = m[1] ?? "";
  let program: string | null = null;
  const p = /\s+(?:for|in|into|to)\s+(?:the\s+)?(.+)$/i.exec(rest);
  if (p) { program = trimName((p[1] ?? "")) || null; rest = rest.slice(0, p.index); }
  const horse = trimName(rest.replace(/^(?:my|our)\s+(?:horse|mare|gelding|colt|filly|foal|yearling)\s+/i, ""));
  if (!horse) return null;
  return { flow: "nominate", horse: cap(horse, 120), program: program ? cap(program, 120) : null };
}

const SELL_VERB = /^(?:please\s+)?(?:(?:i\s+(?:want|need|would\s+like)\s+to|help\s+me|let'?s|can\s+you\s+help\s+me)\s+)?(?:sell|selling|list|post|advertise|put)\b/i;
function parseSell(text: string): Intent | null {
  if (!SELL_VERB.test(text)) return null;
  // "list", "post" and "put" are everyday words ("put the farrier on Tuesday", "list my horses"): they only mean
  // selling when the sentence also says ad, listing, for sale, for lease or on the market.
  const verb = (SELL_VERB.exec(text)?.[0] ?? "").trim().split(/\s+/).pop()?.toLowerCase() ?? "";
  // Words inside quotes are a name ("Put \"Helper ad check\" on Friday"), not the ask.
  const unquoted = text.replace(/["“][^"”]*["”]/g, " ");
  if (["list", "post", "put"].includes(verb) && !/\b(?:ad|ads|listing|advert\w*|for\s+(?:sale|lease)|sell|selling|on\s+(?:the\s+)?market(?:place)?)\b/i.test(unquoted)) return null;
  let rest = text.replace(SELL_VERB, " ");
  rest = rest.replace(/\b(?:an?\s+)?(?:ad|ads|listing|advertisement)\b/gi, " ").replace(/\b(?:up\s+)?for\s+sale\b/gi, " ").replace(/\b(?:up\s+)?(?:on\s+)?(?:the\s+)?(?:market(?:place)?)\b/gi, " ");
  rest = rest.replace(/^\s*(?:for|of|on)\s+/i, " ");
  rest = rest.replace(/\b(?:my|our|the|a|an)\b/gi, " ").replace(/\b(?:horse|mare|gelding|stallion|filly|colt|pony|foal|yearling|named|called)\b/gi, " ");
  rest = rest.replace(/\b(?:for\s+me|please|now|today|online)\b/gi, " ").replace(/^\s*for\s+/i, " ");
  const horse = trimName(rest);
  if (/^(?:it|him|her|them|this|that|one|something|stuff|tack|saddle|trailer)$/i.test(horse)) return { flow: "sell", horse: null };
  return { flow: "sell", horse: horse && horse.length >= 2 && horse.split(" ").length <= 6 ? cap(horse, 120) : null };
}

function parseBreeding(text: string, now: Date): Intent | null {
  if (!/\bbred\b|\bbreeding\s+(?:my|our)\b/i.test(text)) return null;
  const when = parseDateWords(text, now);
  const body = cutOut(text, when);
  const to = /\bbred\s+(?:my\s+|our\s+)?(?:mare\s+)?(.+?)\s+to\s+(.+)$/i.exec(body);
  const clip = (s: string) => trimName(s.replace(/\s+(?:on|last|this|in|for|at|today|yesterday)\s*$/i, ""));
  if (to) {
    const mare = clip((to[1] ?? ""));
    const stallion = clip((to[2] ?? ""));
    if (mare && stallion) return { flow: "breeding", mare: cap(mare, 120), stallion: cap(stallion, 120), date: when?.value ?? null };
  }
  const mareFirst = /\bmare\s+(.+?)\s+(?:was\s+|got\s+|is\s+)?bred\b(.*)$/i.exec(body);
  if (mareFirst) {
    const st = /\bto\s+(.+)$/i.exec((mareFirst[2] ?? ""));
    return { flow: "breeding", mare: cap(clip((mareFirst[1] ?? "")), 120) || null, stallion: st ? cap(clip((st[1] ?? "")), 120) || null : null, date: when?.value ?? null };
  }
  const plain = /^(?:i\s+)?(?:just\s+)?(?:my\s+|our\s+)?(.+?)\s+(?:was\s+|got\s+|is\s+)?bred\b(.*)$/i.exec(body);
  if (plain && when) {
    const st = /\bto\s+(.+)$/i.exec((plain[2] ?? ""));
    const mare = clip((plain[1] ?? "").replace(/^(?:i\s+(?:just\s+)?)/i, ""));
    if (mare && mare.split(" ").length <= 5) return { flow: "breeding", mare: cap(mare, 120), stallion: st ? cap(clip((st[1] ?? "")), 120) || null : null, date: when.value };
  }
  const after = /\bbred\s+(?:my\s+|our\s+)?(?:mare\s+)?(.+)$/i.exec(body);
  if (after && when) {
    const mare = clip((after[1] ?? ""));
    if (mare && mare.split(" ").length <= 5) return { flow: "breeding", mare: cap(mare, 120), stallion: null, date: when.value };
  }
  return null;
}

function parseStallion(text: string): Intent | null {
  if (!/\bstallions?\b|\bstud\b|\bsires?\b/i.test(text)) return null;
  if (/\bfor\s+sale\b|\bservice\b|\bfee\b|\bat\s+stud\b/i.test(text)) return null;
  const wantsCross = /\b(?:cross(?:es)?|nick(?:s)?|match(?:es)?|suit(?:s)?|breed(?:ing)?\s+(?:to|with)|pair|good\s+fit|find|need|pick|choose|recommend|which)\b/i.test(text);
  const mareName = /\b(?:my\s+)?mare\s+(.+)$/i.exec(text) ?? /\b(?:for|on|with)\s+(?:my\s+|our\s+)?(?!a\s|an\s|the\s|me\b)(.+)$/i.exec(text);
  if (!wantsCross && !mareName) return null;
  const mare = mareName ? trimName((mareName[1] ?? "").replace(/^(?:named|called)\s+/i, "")) : "";
  return { flow: "stallion", mare: mare && mare.split(" ").length <= 5 ? cap(mare, 120) : null };
}

function parseResearch(text: string): Intent | null {
  const pats = [
    /^(?:please\s+)?research\s+(.+)$/i,
    /^(?:is|was)\s+(.+?)\s+any\s+good\??$/i,
    /\b(?:race|racing|show|performance|earnings?)\s+(?:record|history|results?)\s+(?:of|for)\s+(.+)$/i,
    /\bhow\s+good\s+(?:is|was)\s+(.+?)\??$/i,
  ];
  for (const re of pats) {
    const m = re.exec(text);
    if (!m) continue;
    const name = trimName((m[1] ?? "").replace(/\s+(?:the\s+)?horse$/i, "").replace(/^(?:the\s+)?horse\s+/i, ""));
    if (name && name.length >= 2 && name.split(" ").length <= 6) return { flow: "research", name: cap(name, 120) };
  }
  return null;
}

/** One sentence -> what the member wants to do, or null when it is just a question. */
export function parseIntent(sentence: string, now: Date = new Date()): Intent | null {
  const text = clean(String(sentence ?? "")).slice(0, 400);
  if (text.length < 3) return null;
  return parseBid(text) ?? parseNominate(text) ?? parseResearch(text) ?? parseSell(text) ?? parseBreeding(text, now) ?? parseStallion(text) ?? parseBrowse(text);
}

// ---------- Deep links ----------

const qs = (o: Record<string, string | null | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** The sentence the chat box starts with from "Research this horse". */
export function researchPrompt(name: string, sire?: string | null, dam?: string | null): string {
  const by = sire || dam ? ` (${[sire && `by ${sire}`, dam && `out of ${dam}`].filter(Boolean).join(" ")})` : "";
  return `Research ${name}${by}: pedigree, race and show record, and offspring earnings, with sources.`;
}

export function intentAction(i: Intent): IntentAction {
  switch (i.flow) {
    case "browse": return { label: "See matching ads", href: marketHref(i.filters) };
    case "bid": return { label: i.lot ? `Bid on lot ${i.lot}` : "Find the lot to bid on", href: `/auctions${qs({ lot: i.lot ? String(i.lot) : null, bid: i.amountCents ? String(Math.round(i.amountCents / 100)) : null })}` };
    case "nominate": return { label: `Check and nominate ${i.horse}`, href: `/incentives/check${qs({ horse: i.horse, program: i.program })}` };
    case "sell": return { label: i.horse ? `Post an ad for ${i.horse}` : "Post an ad", href: i.horse ? `/market/new${qs({ horse: i.horse })}` : "/market/new?kind=horse_sale" };
    case "breeding": return { label: i.mare ? `Track ${i.mare}'s breeding` : "Track a breeding", href: `/breeding/new${qs({ mare: i.mare, stallion: i.stallion, date: i.date })}` };
    case "stallion": return { label: i.mare ? `Find stallions for ${i.mare}` : "Find a stallion", href: `/stallions${qs({ mare: i.mare })}` };
    case "research": return { label: `Open ${i.name}'s record`, href: `/horses${qs({ q: i.name })}` };
  }
}

export const isKindWord = (v: string) => (KINDS as readonly string[]).includes(v);
