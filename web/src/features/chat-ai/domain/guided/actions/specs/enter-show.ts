// Sending an entry. It goes to the show office, so every detail is one the member said, or one question.
import { datesIn, leftOver, taken, tokens, overlaps, type Span } from "../../../../../../core/ai/guided/index.ts";
import { fmtDay } from "../../../../../../../lib/care-dates.ts";
import type { Draft } from "../draft.ts";
import { FILLERS } from "../fillers.ts";
import { spending } from "../gates.ts";
import { horseName } from "../horse.ts";
import type { Spec } from "../spec.ts";
import type { Args, OpenShow } from "../types.ts";
import { best, match, matchShow, type Matched } from "./show-match.ts";

const SHOWN = 4;
const NOTE_MOST = 500;
const NAME_MOST = 3;
const KINDS = /\b(?:shows?|class(?:es)?|races?|events?|barrels?|poles|jackpot|rodeo|futurity|derby|roping|breakaway|[1-5]d)\b/;
const ASKING = /^(?:who|what|when|where|why|how|did|does|do|is|are|was|were|am|has|have|had|should|which|any|tell me|show me|i wonder|wondering)\b/;
const OTHER = /\b(?:remind|calendar|expense|entry fees?|log|record|ride|temp|weight|goals?|ads?|listing|scratch|withdraw|cancel|newsletters?|emails?|alerts?|lessons?|accounts?|passwords?)\b/;
const COMMAND = /\b(?:enter|entry|sign (?:me |us )?up|sign|put (?:me |us )?|put|up|shows?|events?|class(?:es)?|thx|ty)\b/;
const NOT_A_NAME = new Set("i me myself my mine we us he she they him her them someone somebody nobody daughter son kid wife husband friend mom dad the a an not no yes sure dunno idk know maybe none one nope ok okay".split(" "));
// All a reply may hold beside the name it picks.
const REPLY_WORDS = [...FILLERS, "show", "class", "event"];
const RIDERS = [
  /\bwith ((?:my |a |the )?[a-z'-]+(?: [a-z'-]+)?) (?:riding|as (?:the )?rider|up)\b/,
  /\b(?:ridden by|rider(?: name)?(?: is|:)?) ((?:my |a |the )?[a-z'-]+(?: [a-z'-]+)?)(?= *(?:[,.;!]|$))/,
  /[,;]\s*([a-z'-]+) riding\b/,
  /\b((?!(?:and|with|is)\b)[a-z'-]+) (?:is|will be|'ll be) (?:riding|the rider)\b/,
];
const STARTS = /\b(early|middle|mid|late)(?: in the)? (?:draw|run|go|start|drag)\b|\b(?:draw|run|go|start)(?: me| us)? (?:in the )?(early|middle|mid|late)\b/;

const nameOk = (said: string) => {
  const words = tokens(said);
  return words.length > 0 && words.length <= NAME_MOST && words.every((w) => !NOT_A_NAME.has(w.w) && /^[a-z'-]+$/.test(w.w));
};

/** The rider, only when plainly named. "me riding" adds nothing: the entry is the member's. */
function rider(draft: Draft): string | undefined {
  draft.claimAll(/\b(?:with )?(?:me riding|i'm riding|i am riding|i'll ride|i will ride|i'll be riding|i will be riding)\b/);
  const reply = draft.answers.rider?.trim().replace(/[.!]+$/, "");
  let said: string | undefined;
  for (const pattern of RIDERS) {
    const hit = draft.claim(pattern);
    if (hit) { said = hit.part(1)!.text; break; }
  }
  if (reply && nameOk(reply)) return reply;
  if (said && !nameOk(said)) draft.ask("rider", "What is the rider's name?");
  return said;
}

function startPref(draft: Draft): string | undefined {
  const found = draft.claimAll(STARTS).map((hit) => (hit.part(1) ?? hit.part(2))!.low.replace(/^mid$/, "middle"));
  const reply = /^\s*(early|middle|late|none)[.!]*\s*$/i.exec(draft.answers.start_pref ?? "")?.[1]?.toLowerCase();
  if (reply) return reply;
  if (new Set(found).size > 1) draft.ask("start_pref", "Do you want an early, middle or late draw?");
  return found[0];
}

const beside = (message: string, a: Span, b: Span) => /^[\s'-]*s?\s*$/.test(message.slice(Math.min(a.to, b.to), Math.max(a.from, b.from)));

const titled = (show: OpenShow) => `${show.name} (${fmtDay(show.on)})`;
const listed = (names: string[]) => names.slice(0, SHOWN).join(", ");

/** The shows a text points to: by name or place, and on the day it says. */
function showsIn(draft: Draft): { hits: Matched<OpenShow>[]; days: ReturnType<typeof datesIn> } {
  const all = draft.records.shows.map((s) => matchShow(draft.message, s, draft.used));
  const named = all.filter((m) => m.strong > 0);
  const nameSpans = named.flatMap((m) => m.spans);
  const days = datesIn(draft.message, draft.today, "future").filter((d) => !taken(d, draft.used) && !nameSpans.some((s) => overlaps(s, d)));
  if (!days.length) return { hits: best(named), days };
  const onDay = (named.length ? named : all).filter((m) => days.every((d) => d.sure && d.day === m.row.on));
  return { hits: best(onDay), days };
}

/** A reply counts only when every word of it went into the choice, so "not the finals" picks nothing. */
function only<T>(reply: Draft, hits: Matched<T>[], days: { from: number; to: number }[] = []): Matched<T> | null {
  const one = hits.length === 1 ? hits[0]! : null;
  return one && !leftOver(reply.message, [...one.spans, ...days], REPLY_WORDS).words.length ? one : null;
}

function pickShow(draft: Draft): OpenShow {
  const said = showsIn(draft), reply = draft.reply("show"), read = reply ? showsIn(reply) : null;
  const one = (read && only(reply!, read.hits, read.days)) || (said.hits.length === 1 ? said.hits[0]! : null);
  if (!one) {
    const some = said.hits.length ? said.hits.map((m) => m.row) : draft.records.shows;
    draft.ask("show", `Which show do you mean: ${listed(some.map(titled))}?`);
  }
  // Only the chosen show's own words are used; any other word still has to be explained.
  draft.take(...matchShow(draft.message, one!.row, draft.used).spans, ...said.days);
  return one!.row;
}

function pickClass(draft: Draft, show: OpenShow): string {
  const open = show.classes, names = listed(open.map((c) => c.name));
  if (!open.length) draft.ask("show", `No class is open for entries at ${show.name} right now, so I haven't entered anything. Which other show do you mean?`);
  const read = (from: Draft) => best(open.map((c) => match(from.message, c, c.name, "", from.used)).filter((m) => m.strong + m.weak > 0));
  const reply = draft.reply("class"), answer = reply ? only(reply, read(reply)) : null;
  const hits = read(draft), one = answer ?? (hits.length === 1 ? hits[0]! : null);
  if (!one) {
    draft.ask("class", hits.length ? `Which class do you mean: ${listed(hits.map((m) => m.row.name))}?` : `Which class at ${show.name}? Open for entries: ${names}.`);
  }
  const spans = match(draft.message, one!.row, one!.row.name, "", draft.used).spans;
  draft.take(...spans);
  // A word right beside the class ("senior 4D") may mean another class, maybe a closed one.
  const near = tokens(draft.message).find((t) => !taken(t, draft.used) && !FILLERS.includes(t.w) && spans.some((s) => beside(draft.message, t, s)));
  if (!answer && near) draft.ask("class", `I don't see an open class for "${draft.slice(near)}" at ${show.name}. Open for entries: ${names}.`);
  return one!.row.id;
}

function fill(draft: Draft): Args {
  if (!draft.records.shows.length) draft.ask("show", "I don't see any upcoming shows open to enter right now, so I haven't entered anything. What is the show called?");
  const note = draft.claim(/\bnotes?\s*:\s*(\S[\s\S]*)$/)?.part(1)?.text;
  if (note && note.length > NOTE_MOST) draft.ask("extra", "That note is too long. Say the entry again with a shorter note.");
  const rider_name = rider(draft), start_pref = startPref(draft);
  draft.claimAll(COMMAND);
  // A show name said in part ("Maple Creek") is held while the horse is read, so it is never taken for a horse.
  const mark = draft.used.length;
  for (const show of draft.records.shows) {
    const hit = matchShow(draft.message, show, draft.used);
    if (hit.run) draft.take(...hit.spans.filter((s) => hit.spans.some((o) => o !== s && beside(draft.message, s, o))));
  }
  const phrases = draft.used.slice(mark);
  const horse = horseName(draft, true)!;
  draft.used = draft.used.filter((s) => !phrases.includes(s));
  const show = pickShow(draft);
  const class_id = pickClass(draft, show);
  return { event_slug: show.slug, class_id, horse, rider_name, start_pref, notes: note };
}

export const enterShow: Spec = {
  key: "enter_show",
  asks: "Enter one of my horses in a class at a show",
  words: ["enter", "sign up", "entry", "show", "class", "jackpot"],
  gate: (low) => !ASKING.test(low) && !OTHER.test(low) && !spending(low) && (
    /\benter\b.*\b(?:in|at|into)\b/.test(low) || /\bsign (?:me |us )?up\b.*\b(?:for|at|in)\b/.test(low) || (/\b(?:enter|sign (?:me |us |[a-z]+ )?up)\b/.test(low) && KINDS.test(low))
    || (/\bput\b.*\bin(?:to)?\b/.test(low) && KINDS.test(low))),
  leads: true,
  needs: ["shows"],
  fill,
};
