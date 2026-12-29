import { weekday } from "../../../../../../../lib/care-dates.ts";
import { fold, type Span } from "../words.ts";
import { dayIndex, type Lean } from "./calendar.ts";
import { NUMBER_RULES } from "./date-numbers.ts";
import { WORD_RULES } from "./date-words.ts";
import { scanner } from "./scan.ts";

export type DateFound = Span & { day: string; sure: boolean };
export type BadDate = Span & { raw: string };
/** Words that point at a day but were not worked out, such as "Tuesday before last". */
export type UnreadDate = BadDate;

// "The week after Nov 3" is not Nov 3; "around Friday" may not be Friday.
const MOVED = /\b(?:days?|weeks?|months?|years?) (?:before|after|from|prior to|since) (?:the )?$/;
// A year, a month or a repeat said beside the day, that the reader did not take into it.
const ELSEWHERE_BEFORE = /\b(?:(?:last|next) year,?|every (?:[a-z]+ )?)\s*(?:on )?(?:the )?$/;
const ELSEWHERE_AFTER = /^(?:,? ?'\d\d|,? (?:of )?(?:19|20)\d\d\b|,? (?:of )?(?:last|next) year\b)/;
const UNSURE_BEFORE = /\b(?:around|about|maybe|probably|roughly|before|after|either|or|not|week of|i think|last|next)\s+(?:on |the )?$/;
const UNSURE_AFTER = /^(?:\s*-\s*\d|ish\b|,? or\b| (?:to|and|through) \d| maybe\b|(?:,| and| &| to| through)? (?:the )?\d{1,2}(?:st|nd|rd|th)\b| i think\b|\?)/;
const NAMED_DAY = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tue|tues|wed|thu|thurs|fri|sat|sun)\b\.?,? (?:(?:on )?the )?$/;

function read(message: string, today: string, lean: Lean): { dates: DateFound[]; bad: BadDate[]; unread: UnreadDate[] } {
  const low = fold(message), scan = scanner(low), dates: DateFound[] = [], bad: BadDate[] = [], unread: UnreadDate[] = [];
  const skip = (span: Span) => unread.push({ raw: message.slice(span.from, span.to), from: span.from, to: span.to });
  const add = (span: Span, found: { day: string; sure: boolean }) => {
    const before = low.slice(0, span.from), after = low.slice(span.to);
    if (MOVED.test(before) || ELSEWHERE_BEFORE.test(before) || ELSEWHERE_AFTER.test(after)) return void skip(span);
    const sure = found.sure && !UNSURE_BEFORE.test(before) && !UNSURE_AFTER.test(after);
    dates.push({ day: found.day, sure, ...span });
  };
  // Written dates go first, so that "Tuesday, Nov 3" is one day.
  for (const rule of NUMBER_RULES) {
    scan.each(rule.pattern, (m, span) => {
      const found = rule.read(m, today, lean, low);
      if (!found) return false;
      const named = NAMED_DAY.exec(low.slice(0, span.from));
      const whole = named ? { from: named.index, to: span.to } : span;
      if (named) scan.used.push({ from: named.index, to: span.from });
      if (found === "bad") bad.push({ raw: message.slice(span.from, span.to), ...span });
      else add(whole, { day: found.day, sure: found.sure && (!named || dayIndex(named[1]!) === weekday(found.day)) });
      return true;
    });
  }
  for (const rule of WORD_RULES) {
    scan.each(rule.pattern, (m, span) => {
      const found = rule.read(m, today, lean);
      if (found) add(span, found);
      else skip(span);
    });
  }
  const inOrder = (a: Span, b: Span) => a.from - b.from;
  return { dates: dates.sort(inOrder), bad: bad.sort(inOrder), unread: unread.sort(inOrder) };
}

/** Every day the message names. US order: 11/3 is November 3. */
export const datesIn = (message: string, today: string, lean: Lean): DateFound[] => read(message, today, lean).dates;
/** Phrases about a day that have no answer here. An action must ask about these, never fill in today. */
export const unreadDates = (message: string, today: string, lean: Lean = "past"): UnreadDate[] => read(message, today, lean).unread;
/** Days that don't exist, such as Feb 30. */
export const badDates = (message: string, today: string, lean: Lean = "past"): BadDate[] => read(message, today, lean).bad;
