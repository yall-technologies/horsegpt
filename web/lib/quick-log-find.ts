import { addDays, addMonths, weekday } from "./care-dates.ts";
import { need } from "../src/core/data/need.ts";
import { type Fail, type QContext, type QHorse, fail } from "./quick-log-types.ts";

// ---------------------------------------------------------------- text helpers
export const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const WORD_NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
export const NUM = "(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
export const numOf = (s: string): number => WORD_NUM[s] ?? Number(s);
export const clean = (s: string) => s.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const pad2 = (n: number) => String(n).padStart(2, "0");
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const centsWords = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;

export function daysIn(y: number, m: number) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
export function validYmd(y: number, m: number, d: number) { return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m); }
export const ymd = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`;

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
export function fixYear(y: number, mo: number, d: number, noYear: boolean, today: string, mode: "past" | "future"): string {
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
export const STOP = new Set(("done dose dosed date all the and for got give gave with from that this have has was were feed fed food hay grain flu feel feels fine good great lost lame tired sore cold hot warm yes no not now off out on at to of in is it my me our one two year month week day days weeks months years pulse temp resp rate breath breaths bcs score body weight weighs lbs pounds scoop flake flakes shot shots dental teeth worm worms farrier vet trim shoes shod coggins bill spent paid share remind every next last note noted today yesterday tomorrow morning noon night evening dinner supper lunch breakfast bedtime senior smartpak ivermectin").split(" "));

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

export type Mention = { horse: QHorse; start: number; end: number; exact: boolean };
export const hDisplay = (h: QHorse) => h.callName?.trim() || h.name;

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

// ---------------------------------------------------------------- horse pick shared by every parser
export function pickHorses(text: string, ctx: QContext, opts: { many: boolean; need: boolean }): { horses: QHorse[]; note?: string; rest: string } | Fail {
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
export const isFail = (x: unknown): x is Fail => !!x && typeof x === "object" && (x as Fail).ok === false;
