// Quick log: one sentence in, one typed draft out. No AI key and no network: plain rules, unit-tested in tests/unit/quick-log.test.mjs.
// "Dobe 99.8, pulse 38" is a vitals reading. "Dobe got Flu/Rhino today, due in 6 months" is a care record. "Dobe: 6 lb Senior, 2 flakes" is a
// feed plan. "remind me Friday to call the farrier" is a reminder. "spent $85 on farrier for Dobe" is an expense. "bill Jo $450 for December
// training" is a draft invoice. "share Dobe's health with Dr. Lee for 7 days" is an expiring link. Anything else comes back as
// "I didn't understand" with examples. The screen shows the draft as one confirm card; nothing is saved until the member taps Save.
// Pure: it never reads the clock or the database. Dates are "YYYY-MM-DD" in the member's own time zone.
import { addDays, addMonths, repeatRule, weekday } from "./care-dates.ts";
import { CARE_KINDS } from "./care-kinds.ts";
import { INTERVALS, rollNext, type Category } from "./due-rules.ts";
import { checkVital, readEntered, VITALS, type VitalDetails, type VitalKey, type VitalStatus } from "./vitals.ts";

import { need } from "../src/core/data/need.ts";
// ---------------------------------------------------------------- types
export type QHorse = { id: string; name: string; callName?: string | null };
export type QClient = { id: string; name: string };
export type QContext = { horses: QHorse[]; clients?: QClient[]; today: string; tz?: string };

export type VitalFlag = { key: VitalKey; label: string; value: string; status: Exclude<VitalStatus, "normal" | "none">; words: string };
export type VitalsDraft = { type: "vitals"; horseId: string; horseName: string; date: string; details: VitalDetails; flags: VitalFlag[] };

export type CareDraft = {
  type: "care"; horseIds: string[]; horseNames: string[]; appKind: string; area: string; kindLabel: string; title: string; date: string;
  product: string | null; nextDueOn: string | null; nextSource: "said" | "default" | "none"; centsEach: number | null; centsTotal: number | null;
};
export type FeedLine = { time: "morning" | "noon" | "evening" | "night"; kind: "hay" | "grain" | "supplement" | "other"; product: string; amount: number | null; unit: string | null; soaked: boolean };
export type FeedDraft = { type: "feed"; horseId: string; horseName: string; lines: FeedLine[] };
export type ReminderDraft = {
  type: "reminder"; title: string; date: string; time: string | null; repeat: string | null; repeatWords: string | null;
  horseId: string | null; horseName: string | null; area: string;
};
export type ExpenseDraft = { type: "expense"; kind: string; kindLabel: string; cents: number; date: string; vendor: string | null; horses: { id: string; name: string; cents: number }[]; notes: string | null };
export type InvoiceDraft = { type: "invoice"; clientId: string; clientName: string; cents: number; description: string; date: string };
export type ShareDraft = { type: "share"; horseId: string; horseName: string; days: 1 | 7 | 30; preset: "vet" | "sale" | "all"; presetWords: string; recipient: string | null };
export type RideKind = "ride" | "lesson" | "trail" | "workout" | "pattern" | "fitness";
export type RideDraft = {
  type: "ride"; kind: RideKind; kindLabel: string; horseId: string | null; horseName: string | null; date: string; minutes: number | null;
  what: string | null; howItWent: number | null; notes: string;
};
export type Draft = VitalsDraft | CareDraft | FeedDraft | ReminderDraft | ExpenseDraft | InvoiceDraft | ShareDraft | RideDraft;

export type Fail = { ok: false; reason: "empty" | "unclear" | "no_horse" | "no_client" | "bad_number"; message: string; examples: string[]; fixHref?: string; fixLabel?: string };
export type QuickResult = { ok: true; draft: Draft; notes: string[] } | Fail;

export const EXAMPLES = [
  "Dobe 99.8, pulse 38, resp 12, 1100 lb",
  "Dobe got Flu/Rhino today, due in 6 months",
  "farrier for Dobe and Lucy yesterday $85",
  "dewormed all horses with ivermectin",
  "Dobe: 6 lb Senior, 2 flakes, SmartPak at night",
  "remind me Friday to call the farrier",
  "every 8 weeks farrier for Dobe",
  "spent $85 on farrier for Dobe",
  "bill Jo $450 for December training",
  "share Dobe's health with Dr. Lee for 7 days",
  "rode Dobe 45 minutes, loping circles",
];
const fail = (reason: Fail["reason"], message: string, extra: Partial<Fail> = {}): Fail => ({ ok: false, reason, message, examples: EXAMPLES, ...extra });

// ---------------------------------------------------------------- text helpers
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WORD_NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const NUM = "(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
const numOf = (s: string): number => WORD_NUM[s] ?? Number(s);
const clean = (s: string) => s.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const pad2 = (n: number) => String(n).padStart(2, "0");
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const centsWords = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;

function daysIn(y: number, m: number) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function validYmd(y: number, m: number, d: number) { return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m); }
const ymd = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`;

// ---------------------------------------------------------------- dates
export type Found<T> = { value: T; rest: string };
/** Find a day in the sentence. mode "past": records (Friday = the last one). "future": reminders (Friday = the next one). */
export function findDate(text: string, today: string, mode: "past" | "future"): Found<string | null> {
  let t = " " + text + " ";
  const take = (re: RegExp): RegExpExecArray | null => { const m = re.exec(t); if (m) t = t.slice(0, m.index) + " " + t.slice(m.index + m[0].length); return m; };
  const [ty = 0, tm = 0, td = 0] = today.split("-").map(Number);
  let m: RegExpExecArray | null;
  if ((m = take(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/i))) { const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]); if (validYmd(y, mo, d)) return { value: ymd(y, mo, d), rest: t }; }
  if ((m = take(/\b(?:on\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/i))) {
    const mo = Number(m[1]), d = Number(m[2]); let y = m[3] ? Number(m[3]) : ty; if (m[3] && m[3].length === 2) y += 2000;
    if (validYmd(y, mo, d)) return { value: fixYear(y, mo, d, !m[3], today, mode), rest: t };
  }
  const monRe = new RegExp(`\\b(?:on\\s+)?(${MONTHS.map((x) => x + "[a-z]*").join("|")})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "i");
  if ((m = take(monRe))) {
    const mo = MONTHS.indexOf((m[1] ?? "").slice(0, 3).toLowerCase()) + 1, d = Number(m[2]); const y = m[3] ? Number(m[3]) : ty;
    if (validYmd(y, mo, d)) return { value: fixYear(y, mo, d, !m[3], today, mode), rest: t };
  }
  if ((m = take(/\bday before yesterday\b/i))) return { value: addDays(today, -2), rest: t };
  if ((m = take(/\byesterday\b/i))) return { value: addDays(today, -1), rest: t };
  if ((m = take(/\b(?:today|tonight|this morning|this afternoon|this evening)\b/i))) return { value: today, rest: t };
  if ((m = take(/\btomorrow\b/i))) return { value: addDays(today, 1), rest: t };
  if ((m = take(new RegExp(`\\b${NUM}\\s+(day|week|month)s?\\s+ago\\b`, "i")))) { const n = numOf((m[1] ?? "").toLowerCase()); const u = (m[2] ?? "").toLowerCase(); return { value: u === "day" ? addDays(today, -n) : u === "week" ? addDays(today, -7 * n) : addMonths(today, -n), rest: t }; }
  if (mode === "future" && (m = take(new RegExp(`\\bin\\s+${NUM}\\s+(day|week|month)s?\\b`, "i")))) { const n = numOf((m[1] ?? "").toLowerCase()); const u = (m[2] ?? "").toLowerCase(); return { value: u === "day" ? addDays(today, n) : u === "week" ? addDays(today, 7 * n) : addMonths(today, n), rest: t }; }
  if ((m = take(/\blast week\b/i))) return { value: addDays(today, -7), rest: t };
  if ((m = take(/\bnext week\b/i))) return { value: addDays(today, 7), rest: t };
  if ((m = take(/\bnext month\b/i))) return { value: addMonths(today, 1), rest: t };
  const wdRe = /\b(?:(last|next|this|on)\s+)?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|sday|nesday|rsday|urday)?\b/i;
  if ((m = take(wdRe))) {
    const wd = WEEKDAYS.indexOf((m[2] ?? "").slice(0, 3).toLowerCase()); const w = (m[1] ?? "").toLowerCase();
    return { value: weekdayDate(today, wd, w === "last" ? "past" : w === "next" ? "future" : mode, w === "next"), rest: t };
  }
  return { value: null, rest: t };
}
function fixYear(y: number, mo: number, d: number, noYear: boolean, today: string, mode: "past" | "future"): string {
  const s = ymd(y, mo, d);
  if (!noYear) return s;
  if (mode === "past" && s > today) return validYmd(y - 1, mo, d) ? ymd(y - 1, mo, d) : s;
  if (mode === "future" && s < today) return validYmd(y + 1, mo, d) ? ymd(y + 1, mo, d) : s;
  return s;
}
/** The nearest weekday strictly before (past) or after (future) today. "next Friday" always means the one after the coming one if that is within 7 days... kept simple: strictly after today. */
export function weekdayDate(today: string, wd: number, dir: "past" | "future", _next = false): string {
  const cur = weekday(today);
  if (dir === "past") { const back = ((cur - wd + 7) % 7) || 7; return addDays(today, -back); }
  const fwd = ((wd - cur + 7) % 7) || 7;
  return addDays(today, fwd);
}

/** "due in 6 months", "again in 8 weeks", "recheck in 2 weeks", "next due in 3 months". */
export function findNextDue(text: string, from: string): Found<{ date: string | null; none: boolean }> {
  let t = " " + text + " ";
  const none = /\b(no reminder|don'?t remind|no next|no due)\b/i.exec(t);
  if (none) { t = t.replace(none[0], " "); return { value: { date: null, none: true }, rest: t }; }
  const re = new RegExp(`\\b(?:next\\s+)?(?:due|again|recheck|re-check|repeat|renew|good for|expires?)\\s+(?:in\\s+|every\\s+)?${NUM}\\s*(day|week|month|year|wk|mo|yr)s?\\b`, "i");
  const m = re.exec(t);
  if (m) {
    t = t.replace(m[0], " ");
    const n = numOf((m[1] ?? "").toLowerCase()); const u = (m[2] ?? "").toLowerCase();
    const date = u === "day" ? addDays(from, n) : u.startsWith("w") ? addDays(from, 7 * n) : u.startsWith("m") ? addMonths(from, n) : addMonths(from, 12 * n);
    return { value: { date, none: false }, rest: t };
  }
  const re2 = /\b(?:next\s+)?due\s+(?:on\s+)?((?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)|(?:\d{4}-\d{2}-\d{2})|(?:[a-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?))\b/i.exec(t);
  if (re2) {
    const f = findDate((re2[1] ?? ""), from, "future");
    if (f.value) { t = t.replace(re2[0], " "); return { value: { date: f.value, none: false }, rest: t }; }
  }
  return { value: { date: null, none: false }, rest: t };
}

// ---------------------------------------------------------------- money
/** "$85", "$1,200.50", "85 dollars", "85 bucks". Returns whole cents. */
export function findMoney(text: string): Found<number | null> {
  const t = " " + text + " ";
  const m = /\$\s*(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:dollars|bucks|usd)\b/i.exec(t);
  if (!m) return { value: null, rest: t };
  const cents = Math.round(Number((m[1] ?? m[2] ?? "").replace(/,/g, "")) * 100);
  return { value: Number.isFinite(cents) ? cents : null, rest: t.replace(m[0], " ") };
}

// ---------------------------------------------------------------- horses
const STOP = new Set(("done dose dosed date all the and for got give gave with from that this have has was were feed fed food hay grain flu feel feels fine good great lost lame tired sore cold hot warm yes no not now off out on at to of in is it my me our one two year month week day days weeks months years pulse temp resp rate breath breaths bcs score body weight weighs lbs pounds scoop flake flakes shot shots dental teeth worm worms farrier vet trim shoes shod coggins bill spent paid share remind every next last note noted today yesterday tomorrow morning noon night evening dinner supper lunch breakfast bedtime senior smartpak ivermectin").split(" "));

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min((cur[j] ?? 0), prev[j - 2] ?? Infinity); // swapped letters count once
    }
    prev = cur;
  }
  return prev[n] ?? Infinity;
}
/** Is this word a (possibly misspelled) match for a name word? Short names must be exact; longer names allow one slip; long ones two. */
export function nearly(word: string, name: string): boolean {
  if (word === name) return true;
  if (STOP.has(word) || name.length < 4 || word.length < 3) return false;
  if (word[0] !== name[0]) return false;
  const d = editDistance(word, name);
  return d <= (word.length >= 5 ? 2 : 1);
}

type Mention = { horse: QHorse; start: number; end: number; exact: boolean };
const hDisplay = (h: QHorse) => h.callName?.trim() || h.name;

/** Which horses the sentence names, with the words they used, ignoring "'s". Words that fit two horses equally are skipped. */
export function findHorses(text: string, horses: QHorse[]): { found: QHorse[]; all: boolean; rest: string; ambiguous: string[] } {
  const words = norm(text.replace(/'s\b/gi, "")).split(" ").filter(Boolean);
  const wordsAt = words.map((w) => w);
  const cands = horses.map((h) => {
    const names = new Set([norm(hDisplay(h)), norm(h.name)].filter(Boolean));
    const phrases = [...names].map((n) => n.split(" "));
    const firsts = [...new Set([...names].map((n) => n.split(" ")[0] ?? ""))].filter((w) => w.length >= 3);
    return { h, phrases, firsts };
  });
  const used = new Array(words.length).fill(false);
  const hits: Mention[] = [];
  const ambiguous: string[] = [];
  // pass 1: whole names (several words), then single words
  for (const pass of [1, 2] as const) {
    for (let i = 0; i < words.length; i++) {
      if (used[i]) continue;
      const matches: Mention[] = [];
      for (const c of cands) {
        if (hits.some((x) => x.horse.id === c.h.id)) continue;
        if (pass === 1) {
          for (const ph of c.phrases) if (ph.length > 1 && ph.every((p, k) => words[i + k] === p || (p.length >= 4 && words[i + k] && nearly((words[i + k] ?? ""), p)))) matches.push({ horse: c.h, start: i, end: i + ph.length, exact: true });
        } else {
          for (const f of [...c.firsts, ...c.phrases.filter((p) => p.length === 1).map((p) => p[0])]) {
            if (words[i] === f) { matches.push({ horse: c.h, start: i, end: i + 1, exact: true }); break; }
          }
        }
      }
      // fuzzy single words only when nothing matched exactly
      if (pass === 2 && !matches.length) {
        for (const c of cands) {
          if (hits.some((x) => x.horse.id === c.h.id)) continue;
          for (const f of [...c.firsts, ...c.phrases.filter((p) => p.length === 1).map((p) => p[0] ?? "")]) if (nearly((words[i] ?? ""), f)) { matches.push({ horse: c.h, start: i, end: i + 1, exact: false }); break; }
        }
      }
      const ids = new Set(matches.map((m) => m.horse.id));
      if (ids.size === 1) { hits.push(need(matches[0], "matches[0]")); for (let k = need(matches[0], "matches[0]").start; k < need(matches[0], "matches[0]").end; k++) used[k] = true; }
      else if (ids.size > 1) { ambiguous.push((words[i] ?? "")); for (let k = i; k < i + 1; k++) used[k] = true; }
    }
  }
  const allRe = /\b(all|every|each)\b(?:\s+(?:of\s+)?(?:the\s+|my\s+|our\s+))?\s*(?:horses?|ponies|pony|animals?|them|everyone|barn)\b|\beveryone\b|\bthe whole barn\b|\ball (?:of )?them\b/i;
  const all = allRe.test(text) && hits.length === 0;
  const rest = words.filter((_, i) => !used[i]).join(" ");
  void wordsAt;
  return { found: hits.sort((a, b) => a.start - b.start).map((x) => x.horse), all, rest, ambiguous };
}

// ---------------------------------------------------------------- the front door
export function parseQuickLog(input: string, ctx: QContext): QuickResult {
  const text = clean(String(input ?? "")).slice(0, 600);
  if (!text) return fail("empty", "Type what happened, in your own words.");
  const lower = text.toLowerCase();
  const kind = intentOf(lower);
  if (!kind) return fail("unclear", "I didn't understand that one. Try something like these:");
  switch (kind) {
    case "share": return parseShare(text, ctx);
    case "reminder": return parseReminder(text, ctx);
    case "invoice": return parseInvoice(text, ctx);
    case "expense": return parseExpense(text, ctx);
    case "vitals": return parseVitals(text, ctx);
    case "feed": return parseFeed(text, ctx);
    case "care": return parseCare(text, ctx);
    case "ride": return parseRide(text, ctx);
  }
}

type Intent = "share" | "reminder" | "invoice" | "expense" | "vitals" | "feed" | "care" | "ride";
// Riding words: "rode 20 minutes", "lesson on Dobe", "trail ride Saturday", "lunged Lucy 15 min", "worked barrels".
const RIDE_RE = /\b(rode|ride|rides|riding|ridden|lessons?|trail|loped|loping|lope|trotted|trotting|cantered|cantering|galloped|schooled|schooling|lunged|lunging|longed|longeing|lunge|longe|ponied|hot ?walked|exercised|conditioning|flatwork|worked (?:on |the )?(?:barrels?|poles|cattle|cows|pattern|patterns|flatwork|circles|lead changes|spins|stops)|barrel pattern|pole pattern|reining pattern|warm(?:ed)? up)\b/i;
const STRONG_VITAL_RE = /\b(temp(?:erature)?|pulse|heart rate|resp(?:iration|irations)?|bpm|bcs|body (?:condition )?score|condition score|weigh(?:s|ed|t)?)\b|°/i;
const CARE_RE = /\b(vaccin\w*|shots?|flu|rhino|tetanus|west nile|wnv|rabies|strangles|eewt|booster|dewormed?|deworming|worm(?:ed|er)?|ivermectin|panacur|fenbendazole|moxidectin|pyrantel|strongid|equimax|quest|farrier|trim(?:med)?|shoes?|shod|shoeing|reset|dental|teeth|float(?:ed)?|coggins|vet|vet visit|exam(?:ined)?|checkup|check-up|chiro\w*|massage|acupuncture|injection|injected)\b/i;
const VITAL_RE = /\b(temp(?:erature)?|pulse|heart rate|hr|resp(?:iration|irations)?|rr|breath(?:s|ing)?|bpm|bcs|body (?:condition )?score|condition score|weigh(?:s|ed|t)?|scale)\b|°|\b(?:9\d|10\d)\.\d\b/i;
const FEED_RE = /\b(flakes?|scoops?|quarts?|qt|cups?|grain|senior|pellets?|alfalfa|timothy|beet pulp|oats|bran|smartpak|supplements?|soaked|twice a day|2x a day|bid)\b|\b\d+(?:\.\d+)?\s*(?:lb|lbs|pounds?|kg)\b.*\b(?:morning|night|noon|evening|am|pm)\b/i;

function intentOf(l: string): Intent | null {
  if (/\bshare\b/.test(l) && /\b(health|records?|report|care|vaccines?|history|papers|file|chart)\b/.test(l)) return "share";
  if (/^\s*(please\s+)?remind\b|^\s*reminder\b|\bremind me\b|^\s*every\s+\w+\s+(day|week|month|year)s?\b|^\s*set (a )?reminder\b/.test(l)) return "reminder";
  if (/\b(bill|invoice|charge)\b/.test(l) && (/\$|\bdollars?\b|\bbucks\b/.test(l) || /\d/.test(l))) return "invoice";
  if (/^\s*(i\s+)?(spent|paid|bought|expense|cost me|pay)\b/.test(l) || /\bspent\b|\bpaid\b|\bbought\b/.test(l)) return "expense";
  if (RIDE_RE.test(l) && !STRONG_VITAL_RE.test(l) && !/\b(vaccin\w*|dewormed?|farrier|dental|coggins|shots?)\b/.test(l)) return "ride";
  const hasFeedWord = /\b(flakes?|scoops?|grain|senior|pellets?|alfalfa|timothy|smartpak|supplements?|beet pulp)\b/.test(l);
  if (VITAL_RE.test(l) && !(hasFeedWord && !/\b(temp|pulse|resp|bcs|body score|weigh)/.test(l))) return "vitals";
  if (/\b\d{3,4}\s*(?:lb|lbs|pounds?)\b/.test(l) && !CARE_RE.test(l) && !hasFeedWord) return "vitals";
  if (FEED_RE.test(l) && !/\b(dewormed?|vaccin\w*|farrier|dental)\b/.test(l)) return "feed";
  if (CARE_RE.test(l)) return "care";
  if (/\$|\bdollars?\b/.test(l)) return "expense";
  return null;
}

// ---------------------------------------------------------------- horse pick shared by every parser
function pickHorses(text: string, ctx: QContext, opts: { many: boolean; need: boolean }): { horses: QHorse[]; note?: string; rest: string } | Fail {
  const f = findHorses(text, ctx.horses);
  if (!ctx.horses.length && opts.need) return fail("no_horse", "Add a horse first, then I can log for it.", { fixHref: "/horses", fixLabel: "Add a horse" });
  if (f.ambiguous.length && !f.found.length) return fail("no_horse", `More than one horse fits "${f.ambiguous[0]}". Use the full name.`, {});
  if (f.all && opts.many) return { horses: ctx.horses, rest: f.rest };
  if (f.all && !opts.many) return fail("no_horse", "This one is for one horse at a time. Say which horse.");
  if (f.found.length) {
    if (!opts.many && f.found.length > 1) return fail("no_horse", `That one is for one horse at a time. Pick one of ${f.found.map(hDisplay).join(" or ")}.`);
    return { horses: f.found, rest: f.rest };
  }
  if (ctx.horses.length === 1) return { horses: ctx.horses, note: `I used ${hDisplay(need(ctx.horses[0], "ctx.horses[0]"))} because it is your only horse.`, rest: f.rest };
  if (!opts.need) return { horses: [], rest: f.rest };
  const names = ctx.horses.slice(0, 6).map(hDisplay).join(", ");
  return fail("no_horse", `Which horse? I didn't find a name I know in that.${names ? ` Your horses: ${names}.` : ""}`);
}
const isFail = (x: unknown): x is Fail => !!x && typeof x === "object" && (x as Fail).ok === false;

// ---------------------------------------------------------------- vitals
const VLABEL: Record<VitalKey, string> = { temp: "Temperature", pulse: "Pulse", resp: "Breathing", weight: "Weight", bcs: "Body score" };
function parseVitals(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: true });
  if (isFail(h)) return h;
  const d = findDate(text, ctx.today, "past");
  let t = " " + d.rest.toLowerCase() + " ";
  const e: { temp?: number; tempUnit?: "F" | "C"; pulse?: number; resp?: number; weight?: number; weightUnit?: "lb" | "kg"; bcs?: number } = {};
  const grab = (re: RegExp): RegExpExecArray | null => { const m = re.exec(t); if (m) t = t.replace(m[0], " "); return m; };
  let m: RegExpExecArray | null;
  if ((m = grab(/\b(?:bcs|body (?:condition )?score|condition score|body condition)\s*(?:is|of|at|:|=)?\s*(\d(?:\.\d)?)(?:\s*(?:\/|out of|of)\s*9)?\b/))) e.bcs = Number(m[1]);
  else if ((m = grab(/\b(\d(?:\.\d)?)\s*(?:\/|out of)\s*9\b/))) e.bcs = Number(m[1]);
  if ((m = grab(new RegExp(`\\b(?:weigh(?:s|ed)?|weight|scale)\\s*(?:is|of|at|:|=)?\\s*(\\d{2,4}(?:\\.\\d+)?)\\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)?\\b`)))) { e.weight = Number(m[1]); e.weightUnit = /^k/.test(m[2] ?? "") ? "kg" : "lb"; }
  else if ((m = grab(/\b(\d{2,4}(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)\b/))) { e.weight = Number(m[1]); e.weightUnit = /^k/.test((m[2] ?? "")) ? "kg" : "lb"; }
  if ((m = grab(/\b(?:pulse|heart ?rate|hr|beats)\s*(?:is|of|at|:|=)?\s*(\d{1,3})\b/)) || (m = grab(/\b(\d{1,3})\s*(?:bpm|beats)\b/))) e.pulse = Number(m[1]);
  if ((m = grab(/\b(?:resp(?:iration|irations|iratory rate)?|rr|breath(?:s|ing)?(?: rate)?)\s*(?:is|of|at|:|=)?\s*(\d{1,3})\b/)) || (m = grab(/\b(\d{1,3})\s*(?:breaths|resp)\b/))) e.resp = Number(m[1]);
  // temperature: "temp 99.8", "99.8", "37.5 c", "99.8°F"
  if ((m = grab(/\b(?:temp(?:erature)?|t)\s*(?:is|of|at|:|=)?\s*(\d{2,3}(?:\.\d+)?)\s*°?\s*(f|c)?\b/))) { e.temp = Number(m[1]); if (m[2]) e.tempUnit = m[2].toUpperCase() as "F" | "C"; }
  else if ((m = grab(/\b(\d{2,3}(?:\.\d+)?)\s*°\s*(f|c)?/)) || (m = grab(/\b(\d{2,3}(?:\.\d+)?)\s*(f|c|fahrenheit|celsius)\b/))) { e.temp = Number(m[1]); e.tempUnit = /^c/.test(m[2] ?? "") ? "C" : /^f/.test(m[2] ?? "") ? "F" : undefined; }
  else if ((m = grab(/\b((?:9\d|10\d)\.\d)\b/)) || (m = grab(/\b(3[5-9]\.\d|4[0-2]\.\d)\b/))) { e.temp = Number(m[1]); }
  if (e.temp != null && !e.tempUnit && e.temp < 60) e.tempUnit = "C";
  // body score when nothing else gave one but a lone digit follows the horse ("Dobe 5")
  if (e.bcs == null && e.temp == null && e.pulse == null && e.resp == null && e.weight == null) return fail("unclear", "I didn't find a number I know. Try like this:", { examples: EXAMPLES.slice(0, 1) });
  const r = readEntered(e);
  if (!r.ok) return fail("bad_number", r.error, { examples: EXAMPLES.slice(0, 1) });
  const horse = need(h.horses[0], "h.horses[0]");
  const flags: VitalFlag[] = [];
  const add = (key: VitalKey, value: number, shown: string) => {
    const c = checkVital(key, value);
    if (c.status !== "normal" && c.status !== "none") flags.push({ key, label: VLABEL[key], value: shown, status: c.status, words: c.words });
  };
  const dd = r.details;
  if (dd.temp_f != null) add("temp", dd.temp_f, `${dd.temp_f} °F`);
  if (dd.pulse != null) add("pulse", dd.pulse, `${dd.pulse}`);
  if (dd.resp != null) add("resp", dd.resp, `${dd.resp}`);
  if (dd.bcs != null) add("bcs", dd.bcs, `${dd.bcs} of 9`);
  const notes = h.note ? [h.note] : [];
  if (e.tempUnit === "C" && dd.temp_f != null) notes.push(`${e.temp} °C is ${dd.temp_f} °F. I save °F.`);
  if (e.weightUnit === "kg" && dd.weight_lb != null) notes.push(`${e.weight} kg is ${dd.weight_lb} lb. I save pounds.`);
  return { ok: true, draft: { type: "vitals", horseId: horse.id, horseName: hDisplay(horse), date: d.value ?? ctx.today, details: dd, flags }, notes };
}

// ---------------------------------------------------------------- rides
const RIDE_KIND_LABEL: Record<RideKind, string> = { ride: "Ride", lesson: "Lesson", trail: "Trail ride", workout: "Workout", pattern: "Pattern work", fitness: "Rider fitness" };
/** How long: "20 minutes", "45 min", "1 hr", "an hour and a half", "1.5 hours", "half an hour", "1h 15m", "hour and 15". */
export function findMinutes(text: string): Found<number | null> {
  let t = " " + text + " ";
  let total = 0, found = false;
  const take = (re: RegExp, f: (m: RegExpExecArray) => number) => { const m = re.exec(t); if (m) { total += f(m); found = true; t = t.replace(m[0], " "); } return !!m; };
  take(/\bhalf an? hours?\b/i, () => 30);
  // "an hour and 15" (minutes word left off or not)
  take(/\b(?:an|one) hour and (\d{1,2})\b(?:\s*(?:minutes?|mins?))?/i, (m) => 60 + Number(m[1]));

  take(new RegExp(`\\b${NUM}\\s*(?:and a half|& a half)\\s*(?:hours?|hrs?)\\b`, "i"), (m) => numOf((m[1] ?? "").toLowerCase()) * 60 + 30);
  take(new RegExp(`\\b${NUM}\\s*(?:hours?|hrs?|h)\\b(?:\\s*and a half\\b)?`, "i"), (m) => Math.round(numOf((m[1] ?? "").toLowerCase()) * 60) + (/and a half/i.test(m[0]) ? 30 : 0));
  if (!found) take(/\b(?:an|one) hour\b(?:\s*and a half\b)?/i, (m) => 60 + (/and a half/i.test(m[0]) ? 30 : 0));
  take(new RegExp(`\\b(?:and\\s+)?${NUM}\\s*(?:minutes?|mins?|m)\\b`, "i"), (m) => numOf((m[1] ?? "").toLowerCase()));
  return { value: found && total > 0 && total <= 1440 ? Math.round(total) : null, rest: t.replace(/\s+/g, " ").trim() };
}
const HOW_WORDS: [RegExp, number][] = [[/\bnot (?:great|good)\b/i, 2], [/\b(great|awesome|amazing|perfect|best|excellent)\b/i, 5], [/\b(good|nice|solid)\b/i, 4], [/\b(ok|okay|fine|alright|so-so)\b/i, 3], [/\b(rough|hard|tough|not great|meh)\b/i, 2], [/\b(bad|terrible|awful|horrible)\b/i, 1]];
const WHAT_WORDS = /\b(barrels?|barrel pattern|poles|pole pattern|cattle|cows|cutting|roping|reining|spins|stops|lead changes|flatwork|jumping|jumps|dressage|circles|loping|trotting|cantering|conditioning|hill work|hills|trail|pattern|groundwork|lunging|longeing|ponying|hot walking)\b/gi;
function parseRide(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: false });
  if (isFail(h)) return h;
  const mins = findMinutes(text);
  const d = findDate(mins.rest, ctx.today, "past");
  const l = text.toLowerCase();
  const kind: RideKind = /\blessons?\b/.test(l) ? "lesson"
    : /\btrail\b/.test(l) ? "trail"
    : /\b(lunged|lunging|longed|longeing|lunge|longe|ponied|hot ?walked|exercised)\b/.test(l) ? "workout"
    : /\b(pattern|patterns)\b/.test(l) ? "pattern"
    : "ride";
  const what = [...new Set((text.match(WHAT_WORDS) ?? []).map((w) => w.toLowerCase()))].slice(0, 4).join(", ") || null;
  const how = HOW_WORDS.find(([re]) => re.test(l))?.[1] ?? null;
  const notes: string[] = h.note ? [h.note] : [];
  if (!h.horses.length && ctx.horses.length > 1) notes.push("No horse named, so it's saved as your ride. Add a horse's name to log it for that horse.");
  if (mins.value == null) notes.push('No time said. Add "45 minutes" if you want the time kept.');
  const date = d.value ?? ctx.today;
  if (date > ctx.today) notes.push("That day is still ahead. Rides are for what already happened: use a reminder for what is coming.");
  const horse = h.horses[0] ?? null;
  return { ok: true, notes, draft: {
    type: "ride", kind, kindLabel: RIDE_KIND_LABEL[kind], horseId: horse?.id ?? null, horseName: horse ? hDisplay(horse) : null, date,
    minutes: mins.value, what, howItWent: how, notes: text.slice(0, 500),
  } };
}

// ---------------------------------------------------------------- care records
type CareRule = { re: RegExp; kind: string; category: Category | null };
const CARE_RULES: CareRule[] = [
  { re: /\bcoggins\b/i, kind: "coggins", category: "coggins" },
  { re: /\b(dewormed?|deworming|worm(?:ed|er)?|ivermectin|panacur|fenbendazole|moxidectin|pyrantel|strongid|equimax|quest)\b/i, kind: "deworm", category: "deworm" },
  { re: /\b(vaccin\w*|shots?|flu|rhino|tetanus|west nile|wnv|rabies|strangles|eewt|booster|potomac)\b/i, kind: "vaccine", category: "vaccine" },
  { re: /\b(farrier|trim(?:med)?|shoes?|shod|shoeing|reset|hoof)\b/i, kind: "trim", category: "farrier" },
  { re: /\b(dental|teeth|float(?:ed)?|tooth)\b/i, kind: "float", category: "dental" },
  { re: /\b(vet|vet visit|exam(?:ined)?|checkup|check-up|chiro\w*|massage|acupuncture|injection|injected|saw the vet|dr\.?)\b/i, kind: "vet_visit", category: null },
];
const VACCINES: [RegExp, string][] = [
  [/flu\s*[\/-]?\s*rhino|flu and rhino/i, "Flu/Rhino"], [/west nile|wnv/i, "West Nile"], [/tetanus/i, "Tetanus"], [/rabies/i, "Rabies"], [/strangles/i, "Strangles"],
  [/eewt|eastern|western encephalo/i, "EEE/WEE/Tetanus"], [/potomac/i, "Potomac horse fever"], [/influenza/i, "Influenza"], [/rhino/i, "Rhino"], [/\bflu\b/i, "Flu"],
];
const DEWORMERS: [RegExp, string][] = [
  [/ivermectin/i, "Ivermectin"], [/panacur|fenbendazole/i, "Fenbendazole (Panacur)"], [/moxidectin|quest/i, "Moxidectin (Quest)"], [/pyrantel|strongid/i, "Pyrantel (Strongid)"], [/equimax/i, "Equimax"],
];
function parseCare(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: true, need: true });
  if (isFail(h)) return h;
  const money = findMoney(text);
  const next = findNextDue(money.rest, ctx.today);
  const dt = findDate(next.rest, ctx.today, "past");
  const rule = CARE_RULES.find((r) => r.re.test(text));
  if (!rule) return fail("unclear", "I couldn't tell what kind of care that was. Try like this:", { examples: EXAMPLES.slice(1, 5) });
  const ck = CARE_KINDS.find((k) => k.key === rule.kind)!;
  const date = dt.value ?? ctx.today;
  const product = rule.kind === "vaccine" ? (VACCINES.find(([re]) => re.test(text))?.[1] ?? null) : rule.kind === "deworm" ? (DEWORMERS.find(([re]) => re.test(text))?.[1] ?? null) : null;
  const notes: string[] = h.note ? [h.note] : [];
  let nextDueOn: string | null = null, nextSource: CareDraft["nextSource"] = "none";
  if (next.value.date) {
    nextDueOn = next.value.date; nextSource = "said";
    if (nextDueOn <= date) { nextDueOn = null; nextSource = "none"; notes.push("The next due day is not after the visit day, so I left it off."); }
  } else if (!next.value.none && rule.category && INTERVALS[rule.category]) {
    nextDueOn = rollNext(rule.category, date); nextSource = nextDueOn ? "default" : "none";
    if (nextDueOn) notes.push(`No next due day said. I used the usual: ${INTERVALS[rule.category]!.words}. Say "due in 3 months" to change it.`);
  }
  const n = h.horses.length;
  const total = /\b(total|altogether|in all|split|between them|for both|for all)\b/i.test(text);
  let centsEach: number | null = null, centsTotal: number | null = null;
  if (money.value != null) {
    if (total && n > 1) { centsTotal = money.value; centsEach = Math.floor(money.value / n); }
    else { centsEach = money.value; centsTotal = money.value * n; }
  }
  const title = product ? `${ck.label}: ${product}` : ck.label;
  const draft: CareDraft = {
    type: "care", horseIds: h.horses.map((x) => x.id), horseNames: h.horses.map(hDisplay), appKind: ck.key, area: ck.area, kindLabel: ck.label, title,
    date, product, nextDueOn, nextSource, centsEach, centsTotal,
  };
  if (dt.value && dt.value > ctx.today) notes.push("That day is still ahead. Records are for what already happened: use a reminder for what is coming.");
  return { ok: true, draft, notes };
}

// ---------------------------------------------------------------- feed
const TIME_WORDS: [RegExp, FeedLine["time"]][] = [
  [/\b(?:morning|a\.?m\.?|breakfast|sunrise|first thing)\b/i, "morning"], [/\b(?:noon|midday|lunch|afternoon)\b/i, "noon"],
  [/\b(?:evening|p\.?m\.?|dinner|supper|dusk)\b/i, "evening"], [/\b(?:night|bedtime|bed time|late)\b/i, "night"],
];
const UNIT_RE = "(lbs?|pounds?|kgs?|kilos?|scoops?|qts?|quarts?|flakes?|cups?|oz|ounces?|cans?|tbsp|tablespoons?|tsp|teaspoons?|biscuits?|pumps?)";
const UNIT_NAME: Record<string, string> = { lb: "lb", lbs: "lb", pound: "lb", pounds: "lb", kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", scoop: "scoop", scoops: "scoop", qt: "qt", qts: "qt", quart: "qt", quarts: "qt", flake: "flake", flakes: "flake", cup: "cup", cups: "cup", oz: "oz", ounce: "oz", ounces: "oz", can: "can", cans: "can", tbsp: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp", tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp", biscuit: "biscuit", biscuits: "biscuit", pump: "pump", pumps: "pump" };
const SUPP = /\b(smartpak|supplements?|vitamins?|electrolytes?|probiotics?|biotin|vitamin e|magnesium|omega|flax|joint|gastro|ulcer|calming|salt|ration balancer|mineral)\b/i;
const HAY = /\b(hay|flakes?|alfalfa|timothy|grass hay|orchard|coastal|bermuda|cubes)\b/i;

export const FEED_TIMES: FeedLine["time"][] = ["morning", "noon", "evening", "night"];
function timesIn(s: string): FeedLine["time"][] {
  const out: FeedLine["time"][] = [];
  for (const [re, t] of TIME_WORDS) if (re.test(s) && !out.includes(t)) out.push(t);
  if (/\b(twice a day|2x a day|2x|two times a day|bid|twice daily|2 times a day)\b/i.test(s)) for (const t of ["morning", "evening"] as const) if (!out.includes(t)) out.push(t);
  if (/\b(three times a day|3x a day|3x|tid|three times daily)\b/i.test(s)) for (const t of ["morning", "noon", "evening"] as const) if (!out.includes(t)) out.push(t);
  return FEED_TIMES.filter((t) => out.includes(t));
}
function parseFeed(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: true });
  if (isFail(h)) return h;
  const horse = need(h.horses[0], "h.horses[0]");
  // Cut the horse's name and a leading "feeding" off, then split into parts.
  let body = " " + text.replace(/['’]s\b/gi, "") + " ";
  for (const w of [horse.name, hDisplay(horse)]) body = body.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "ig"), " ");
  // a misspelled name: drop the first word that fuzzy-matches
  body = body.split(/\s+/).filter((w) => !(w && nearly(norm(w), (norm(hDisplay(horse)).split(" ")[0] ?? "")))).join(" ");
  body = body.replace(/^\s*(?:feeding|feed|diet|gets?|eats?|ration|fed)\s*[:\-]?\s*/i, " ").replace(/^[\s:,\-]+/, "");
  const wholeTimes = timesIn(body.replace(/,/g, " ")).length && /\b(twice a day|2x a day|two times a day|bid|three times a day|3x a day)\b/i.test(body) ? timesIn(body) : [];
  const split = /\bsplit\b/i.test(body);
  const parts = body.split(/\s*(?:,|;|\+|\band\b(?=\s+\d|\s+(?:smartpak|a |some ))|\n)\s*/i).map((s) => s.trim()).filter(Boolean);
  const raw: { time: FeedLine["time"][]; line: Omit<FeedLine, "time"> }[] = [];
  for (const part of parts) {
    let p = " " + part + " ";
    const times = timesIn(p);
    p = p.replace(/\b(?:at|in the|every|each|for)\s+(?:morning|noon|midday|evening|night|bedtime|dinner|breakfast|supper|lunch|afternoon)\b/ig, " ").replace(/\b(?:twice a day|2x a day|2x|two times a day|three times a day|3x a day|bid|split|morning|noon|evening|night|bedtime|breakfast|dinner|supper|a\.?m\.?|p\.?m\.?)\b/ig, " ");
    const am = new RegExp(`\\b(\\d+(?:\\.\\d+)?|\\d+\\s*\\/\\s*\\d+|a|one|two|three|four|half|1/2)\\s*${UNIT_RE}\\b(?:\\s+of)?`, "i").exec(p);
    let amount: number | null = null, unit: string | null = null;
    if (am) {
      const a = (am[1] ?? "").toLowerCase();
      amount = a === "half" ? 0.5 : a.includes("/") ? Number(a.split("/")[0]) / Number(a.split("/")[1]) : WORD_NUM[a] ?? Number(a);
      unit = UNIT_NAME[(am[2] ?? "").toLowerCase()] ?? (am[2] ?? "").toLowerCase();
      p = p.replace(am[0], " ");
    }
    const soaked = /\b(soaked|wet|mash)\b/i.test(p);
    p = p.replace(/\b(soaked|wet|mash|of|some|a little|the|with|plus|then|and|gets|get|eats|feed|fed)\b/ig, " ").replace(/[^\w/&' -]+/g, " ").replace(/\s+/g, " ").trim();
    if (!p && amount == null) { if (soaked && raw.length) need(raw[raw.length - 1], "raw[raw.length - 1]").line.soaked = true; continue; }
    let kind: FeedLine["kind"] = SUPP.test(part) ? "supplement" : HAY.test(part) ? "hay" : "grain";
    if (unit === "flake" || unit === "flake") kind = "hay";
    let product = p;
    if (kind === "hay") product = p ? (/hay/i.test(p) ? p : `${p} hay`) : "Hay";
    if (!product) product = kind === "hay" ? "Hay" : "Feed";
    product = product.split(" ").map((w, i) => (i === 0 || /^[a-z]/.test(w) ? cap(w) : w)).join(" ").replace(/\bHay\b/g, (m, off, s) => (off === 0 ? m : "hay"));
    raw.push({ time: times, line: { kind, product: product.slice(0, 120), amount: amount != null && split && times.length === 0 ? amount : amount, unit, soaked } });
  }
  if (!raw.length) return fail("unclear", "I didn't find what to feed. Try like this:", { examples: [(EXAMPLES[4] ?? "")] });
  const notes: string[] = h.note ? [h.note] : [];
  const lines: FeedLine[] = [];
  let defaulted = false;
  for (const r of raw) {
    let times = r.time;
    if (!times.length) times = wholeTimes.length ? wholeTimes : (defaulted = true, ["morning", "evening"]);
    // "split twice a day": one amount for the day, halved for each feeding
    let amount = r.line.amount;
    if (split && times.length > 1 && amount != null) amount = Math.round((amount / times.length) * 100) / 100;
    for (const t of times) lines.push({ time: t, ...r.line, amount });
  }
  if (defaulted) notes.push('No time said for some of it, so I put it in the morning and evening. Say "at night" or "at noon" to change that.');
  if (raw.some((r) => r.time.length > 1 || wholeTimes.length) && !split) notes.push("Each amount is per feeding. Say \"split\" to divide it between the feedings.");
  lines.sort((a, b) => FEED_TIMES.indexOf(a.time) - FEED_TIMES.indexOf(b.time));
  return { ok: true, draft: { type: "feed", horseId: horse.id, horseName: hDisplay(horse), lines }, notes };
}

// ---------------------------------------------------------------- reminders
const REM_AREAS: [RegExp, string][] = [
  [/\b(farrier|trim|shoes?|shod|hoof)\b/i, "farrier"], [/\b(dental|teeth|float)\b/i, "dental"], [/\b(vaccin\w*|shots?|deworm\w*|coggins|flu|rhino|worm\w*)\b/i, "vaccines"],
  [/\b(vet|doctor|dr\.?|medic\w*|wormer)\b/i, "health"], [/\b(feed|hay|grain|supplement)\b/i, "feed"],
];
function parseReminder(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: false });
  if (isFail(h)) return h;
  const horse = h.horses[0] ?? null;
  let t = " " + text + " ";
  const notes: string[] = [];
  // repeat: "every 8 weeks", "every month", "every other week", "weekly", "monthly"
  let repeat: string | null = null;
  let rm: RegExpExecArray | null;
  if ((rm = new RegExp(`\\bevery\\s+(?:${NUM}\\s+)?(?:other\\s+)?(day|week|month|year)s?\\b`, "i").exec(t))) {
    const other = /other/i.test(rm[0]);
    const n = other ? 2 : rm[1] ? numOf(rm[1].toLowerCase()) : 1;
    const freq = ({ day: "DAILY", week: "WEEKLY", month: "MONTHLY", year: "YEARLY" } as const)[(rm[2] ?? "").toLowerCase() as "day"];
    repeat = repeatRule({ freq, interval: Math.max(1, Math.min(520, Math.round(n))) });
    t = t.replace(rm[0], " ");
  } else if ((rm = /\b(daily|weekly|monthly|yearly|annually)\b/i.exec(t))) {
    repeat = repeatRule({ freq: ({ daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY", annually: "YEARLY" } as const)[(rm[1] ?? "").toLowerCase() as "daily"], interval: 1 });
    t = t.replace(rm[0], " ");
  }
  // time of day
  let time: string | null = null;
  const tm = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b|\bat\s+(\d{1,2}):(\d{2})\b/i.exec(t);
  if (tm) {
    let hh = Number(tm[1] ?? tm[4]); const mm = Number(tm[2] ?? tm[5] ?? 0); const ap = (tm[3] ?? "").toLowerCase();
    if (ap.startsWith("p") && hh < 12) hh += 12; if (ap.startsWith("a") && hh === 12) hh = 0;
    if (hh <= 23 && mm <= 59) { time = `${pad2(hh)}:${pad2(mm)}`; t = t.replace(tm[0], " "); }
  }
  const d = findDate(t, ctx.today, "future");
  t = d.rest;
  let date = d.value;
  if (!date) {
    if (repeat) { const r = /FREQ=(\w+);INTERVAL=(\d+)/.exec(repeat)!; const n = Number(r[2]); date = r[1] === "DAILY" ? addDays(ctx.today, n) : r[1] === "WEEKLY" ? addDays(ctx.today, 7 * n) : r[1] === "MONTHLY" ? addMonths(ctx.today, n) : addMonths(ctx.today, 12 * n); notes.push("The first one is one round from today. Say a day to start on a different one."); }
    else { date = ctx.today; notes.push("No day said, so it is today."); }
  }
  // the title: what is left once the words about reminding are cut away
  let title = t.replace(/\b(please\s+)?(remind me|set (?:a )?reminder|reminder)\b/ig, " ").replace(/\b(?:on|to|that|about|for me)\b(?=\s)/ig, (m) => (m.toLowerCase() === "to" ? " " : " "));
  if (horse) title = title.replace(new RegExp(`\\b(?:for\\s+)?${hDisplay(horse).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:'s)?\\b`, "ig"), " ");
  else title = title.replace(/\bfor\b\s*$/i, " ");
  title = title.replace(/\bfor\s*$/i, "").replace(/[^\w'&/$ -]+/g, " ").replace(/\s+/g, " ").trim();
  // a misspelled name left in the title
  if (horse) title = title.split(" ").filter((w) => !nearly(norm(w), (norm(hDisplay(horse)).split(" ")[0] ?? ""))).join(" ").replace(/\bfor\s*$/i, "").trim();
  title = cap(title);
  if (!title) return fail("unclear", "What should I remind you about? Try like this:", { examples: [(EXAMPLES[5] ?? ""), (EXAMPLES[6] ?? "")] });
  const area = REM_AREAS.find(([re]) => re.test(text))?.[1] ?? "barn";
  const full = horse && !new RegExp(`\\b${norm(hDisplay(horse))}\\b`, "i").test(norm(title)) ? `${title}: ${hDisplay(horse)}` : title;
  const rw = repeat ? (() => { const r = /FREQ=(\w+);INTERVAL=(\d+)/.exec(repeat)!; const n = Number(r[2]); const u = ({ DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" } as Record<string, string>)[(r[1] ?? "")]; return n === 1 ? `Every ${u}` : `Every ${n} ${u}s`; })() : null;
  return { ok: true, draft: { type: "reminder", title: full.slice(0, 200), date, time, repeat, repeatWords: rw, horseId: horse?.id ?? null, horseName: horse ? hDisplay(horse) : null, area }, notes: h.note ? [h.note, ...notes] : notes };
}

// ---------------------------------------------------------------- money
const EXP_KINDS: [RegExp, string, string][] = [
  [/\b(vet|veterinar\w*|exam|x-?ray|surgery|medicine|meds)\b/i, "vet", "Vet"], [/\b(farrier|trim|shoes?|shoeing|hoof)\b/i, "farrier", "Farrier"], [/\b(dental|teeth|float)\b/i, "dental", "Dental"],
  [/\b(hay|grain|feed|senior|pellets?|alfalfa)\b/i, "feed", "Feed"], [/\b(supplements?|smartpak|vitamins?)\b/i, "supplements", "Supplements"], [/\b(bedding|shavings|pine|straw)\b/i, "bedding", "Bedding"],
  [/\bboard(?:ing)?\b/i, "board", "Board"], [/\b(training|trainer|lessons?|coach\w*)\b/i, "training", "Training"], [/\b(entry|entries|entry fees?|nominations?)\b/i, "entries", "Entries"],
  [/\b(fuel|gas|diesel)\b/i, "fuel", "Fuel"], [/\b(haul\w*|trailer)\b/i, "hauling", "Hauling"], [/\b(tack|saddle|bridle|blanket|equipment|boots?)\b/i, "equipment", "Equipment"],
  [/\binsurance\b/i, "insurance", "Insurance"], [/\b(breeding|stud fee|semen)\b/i, "breeding", "Breeding"], [/\b(staff|wages|labor|help)\b/i, "staff", "Staff"],
];
function parseExpense(text: string, ctx: QContext): QuickResult {
  const money = findMoney(text);
  if (money.value == null || money.value <= 0) return fail("bad_number", "How much was it? Put the amount in, like $85.", { examples: [(EXAMPLES[8 - 1] ?? "")] });
  const h = pickHorses(money.rest, ctx, { many: true, need: false });
  if (isFail(h)) return h;
  const d = findDate(money.rest, ctx.today, "past");
  const ek = EXP_KINDS.find(([re]) => re.test(text));
  const kind = ek?.[1] ?? "other", kindLabel = ek?.[2] ?? "Other";
  const vm = /\b(?:from|at|to)\s+([A-Z][\w&'.-]*(?:\s+[A-Z][\w&'.-]*){0,3})/.exec(text);
  const vendor = vm && !h.horses.some((x) => norm(hDisplay(x)) === norm((vm[1] ?? ""))) ? (vm[1] ?? "").trim() : null;
  const n = h.horses.length;
  const horses = h.horses.map((x, i) => ({ id: x.id, name: hDisplay(x), cents: n ? Math.floor(money.value! / n) + (i === 0 ? money.value! - Math.floor(money.value! / n) * n : 0) : 0 }));
  const notes: string[] = h.note ? [h.note] : [];
  if (n > 1) notes.push(`Split evenly between ${n} horses.`);
  if (n === 0) notes.push("No horse named, so this goes on the barn.");
  return { ok: true, draft: { type: "expense", kind, kindLabel, cents: money.value, date: d.value ?? ctx.today, vendor, horses, notes: null }, notes };
}

function parseInvoice(text: string, ctx: QContext): QuickResult {
  const money = findMoney(text);
  if (money.value == null || money.value <= 0) return fail("bad_number", "How much should the bill be? Put the amount in, like $450.", { examples: [(EXAMPLES[8] ?? "")] });
  const clients = ctx.clients ?? [];
  const m = /\b(?:bill|invoice|charge)\s+(?:the\s+)?([A-Za-z][\w'.-]*(?:\s+[A-Za-z][\w'.-]*)?)/i.exec(money.rest);
  const heard = m ? (m[1] ?? "").trim() : "";
  const words = norm(heard).split(" ").filter(Boolean);
  // the client is the longest run of the words after "bill" that fits a client's name
  let found: QClient | null = null;
  for (const c of clients) {
    const cn = norm(c.name).split(" ");
    if (words.some((w) => cn.some((p) => w === p || nearly(w, p)))) { found = c; break; }
  }
  const firstWord = words[0] ?? "";
  const who = heard ? heard.split(" ")[0] : "";
  if (!found) {
    const name = who && !STOP.has(firstWord) ? cap(who.replace(/[.,]$/, "")) : "that person";
    return fail("no_client", `I can't bill ${name}: they aren't a client on your barn team yet. Add them as a client first, then say it again.`, { fixHref: "/barn/team", fixLabel: "Add a client" });
  }
  const desc = money.rest.replace(m![0], " ").replace(/\b(?:for|to|of)\b/i, " ").replace(/\s+/g, " ").replace(/^[\s:,-]+|[\s:,-]+$/g, "").trim();
  const d = findDate(desc, ctx.today, "past");
  const description = cap((d.value ? d.rest : desc).replace(/\s+/g, " ").trim()) || "Services";
  return { ok: true, draft: { type: "invoice", clientId: found.id, clientName: found.name, cents: money.value, description: description.slice(0, 200), date: d.value ?? ctx.today }, notes: ["This makes a draft bill. Nothing goes to the client until you send it from Billing."] };
}

// ---------------------------------------------------------------- share
function parseShare(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: true });
  if (isFail(h)) return h;
  const horse = need(h.horses[0], "h.horses[0]");
  const notes: string[] = h.note ? [h.note] : [];
  let days: 1 | 7 | 30 = 7;
  const dm = new RegExp(`\\bfor\\s+${NUM}\\s*(hour|day|week|month)s?\\b|\\b${NUM}\\s*-?\\s*(hour|day|week|month)s?\\b`, "i").exec(text);
  if (/\b(a week|one week|1 week|week)\b/i.test(text) && !dm) days = 7;
  if (dm) {
    const n = numOf((dm[1] ?? dm[3] ?? "").toLowerCase()); const u = (dm[2] ?? dm[4] ?? "").toLowerCase();
    const want = u === "hour" ? 1 : u === "day" ? n : u === "week" ? n * 7 : n * 30;
    days = want <= 1 ? 1 : want <= 7 ? 7 : 30;
    if (![1, 7, 30].includes(want)) notes.push(`Links last 1, 7 or 30 days. I picked ${days} days${want > 30 ? ", the longest" : ""}.`);
    if (want > 30) notes.push("30 days is the longest a link can last.");
  } else if (/\btomorrow|overnight|24 hours\b/i.test(text)) days = 1;
  const rm = /\bwith\s+((?:dr\.?\s+)?[A-Za-z][\w'.-]*(?:\s+[A-Za-z][\w'.-]*)?)/i.exec(text);
  const recipient = rm ? (rm[1] ?? "").replace(/\s+(for|until|to)\b.*$/i, "").trim() : null;
  const preset = /\b(sale|sell|selling|buyer|pre-?purchase)\b/i.test(text) ? "sale" : /\b(everything|all records|all of it|full)\b/i.test(text) ? "all" : "vet";
  const presetWords = preset === "vet" ? "Last 12 months of visits and shots, medicines, usual vitals, allergies and notes. No money." : preset === "sale" ? "Shots, deworming, papers, health and vet history, farrier, dental and vitals. No money." : "Every section, including expenses.";
  notes.push("This makes a link anyone who has it can open until it runs out. You can take it back any time.");
  return { ok: true, draft: { type: "share", horseId: horse.id, horseName: hDisplay(horse), days, preset, presetWords, recipient }, notes };
}

// ---------------------------------------------------------------- the words the confirm card shows
export type Card = { heading: string; lines: { label: string; value: string }[]; flags: { level: "watch" | "call"; text: string }[]; saveLabel: string };
const tidyDate = (ymd: string, today: string) => {
  if (ymd === today) return "Today";
  if (ymd === addDays(today, -1)) return "Yesterday";
  if (ymd === addDays(today, 1)) return "Tomorrow";
  const [y = 0, m = 0, d = 0] = ymd.split("-").map(Number);
  return `${MONTH_NAMES[m - 1] ?? ""} ${d}${y !== Number(today.slice(0, 4)) ? `, ${y}` : ""}`;
};
const joinNames = (n: string[]) => (n.length <= 2 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);
const TIME_LABEL: Record<FeedLine["time"], string> = { morning: "Morning", noon: "Noon", evening: "Evening", night: "Night" };

export function cardFor(d: Draft, today: string): Card {
  switch (d.type) {
    case "vitals": {
      const v = d.details; const rows: { label: string; value: string }[] = [];
      if (v.temp_f != null) rows.push({ label: "Temperature", value: `${v.temp_f} °F` });
      if (v.pulse != null) rows.push({ label: "Pulse", value: `${v.pulse} a minute` });
      if (v.resp != null) rows.push({ label: "Breathing", value: `${v.resp} a minute` });
      if (v.weight_lb != null) rows.push({ label: "Weight", value: `${v.weight_lb} lb` });
      if (v.bcs != null) rows.push({ label: "Body score", value: `${v.bcs} of 9` });
      return { heading: "Vitals", lines: [{ label: "Horse", value: d.horseName }, { label: "Day", value: tidyDate(d.date, today) }, ...rows],
        flags: d.flags.map((f) => ({ level: f.status === "urgent" ? "call" as const : "watch" as const, text: `${f.label} ${f.value}: ${f.words}` })), saveLabel: "Save vitals" };
    }
    case "care": {
      const lines = [{ label: d.horseNames.length > 1 ? "Horses" : "Horse", value: joinNames(d.horseNames) }, { label: "What", value: d.title }, { label: "Day", value: tidyDate(d.date, today) }];
      lines.push({ label: "Next due", value: d.nextDueOn ? `${tidyDate(d.nextDueOn, today)}${d.nextSource === "default" ? " (the usual)" : ""}` : "None" });
      if (d.centsEach != null) lines.push({ label: "Cost", value: d.horseIds.length > 1 ? `${centsWords(d.centsEach)} each (${centsWords(d.centsTotal ?? d.centsEach * d.horseIds.length)} total)` : centsWords(d.centsEach) });
      return { heading: d.kindLabel, lines, flags: [], saveLabel: "Save record" };
    }
    case "feed": {
      const byTime = FEED_TIMES.filter((t) => d.lines.some((l) => l.time === t));
      return { heading: "Feeding", lines: [{ label: "Horse", value: d.horseName }, ...byTime.map((t) => ({ label: TIME_LABEL[t], value: d.lines.filter((l) => l.time === t).map((l) => [l.amount != null ? `${l.amount}${l.unit ? ` ${l.unit}${l.amount !== 1 && !["lb", "kg", "oz", "qt", "tbsp", "tsp"].includes(l.unit) ? "s" : ""}` : ""}` : null, l.soaked ? "soaked" : null, l.product].filter(Boolean).join(" ")).join(", ") }))], flags: [], saveLabel: "Add to feed plan" };
    }
    case "reminder":
      return { heading: "Reminder", lines: [{ label: "What", value: d.title }, { label: "Day", value: `${tidyDate(d.date, today)}${d.time ? ` at ${d.time}` : ""}` }, ...(d.repeatWords ? [{ label: "Repeats", value: d.repeatWords }] : [])], flags: [], saveLabel: "Save reminder" };
    case "expense":
      return { heading: "Expense", lines: [{ label: "What", value: d.kindLabel }, { label: "Amount", value: centsWords(d.cents) }, { label: "Day", value: tidyDate(d.date, today) }, { label: "Horse", value: d.horses.length ? joinNames(d.horses.map((x) => x.name)) : "The barn" }, ...(d.vendor ? [{ label: "Paid to", value: d.vendor }] : [])], flags: [], saveLabel: "Save expense" };
    case "invoice":
      return { heading: "Draft bill", lines: [{ label: "Client", value: d.clientName }, { label: "Amount", value: centsWords(d.cents) }, { label: "For", value: d.description }], flags: [], saveLabel: "Make draft bill" };
    case "ride": {
      const hm = d.minutes == null ? null : d.minutes >= 60 ? `${Math.floor(d.minutes / 60)} hr${d.minutes % 60 ? ` ${d.minutes % 60} min` : ""}` : `${d.minutes} min`;
      const HOW = ["", "Rough", "Not great", "OK", "Good", "Great"];
      return { heading: d.kindLabel, lines: [{ label: "Horse", value: d.horseName ?? "No horse (your own log)" }, { label: "Day", value: tidyDate(d.date, today) },
        ...(hm ? [{ label: "How long", value: hm }] : []), ...(d.what ? [{ label: "Worked on", value: d.what }] : []), ...(d.howItWent ? [{ label: "How it went", value: HOW[d.howItWent] ?? "" }] : [])],
        flags: [], saveLabel: "Save to ride log" };
    }
    case "share":
      return { heading: "Share link", lines: [{ label: "Horse", value: d.horseName }, { label: "What", value: d.presetWords }, { label: "Works for", value: plural(d.days, "day") }, ...(d.recipient ? [{ label: "For", value: d.recipient }] : [])], flags: [], saveLabel: "Make link" };
  }
}
void VITALS;
