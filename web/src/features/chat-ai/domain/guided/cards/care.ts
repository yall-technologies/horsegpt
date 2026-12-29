// Cards about care: the last one, when the next is due, how many, and the dates behind "are the shots current".
import { covers, type Card } from "../records.ts";
import { askedFor, plural, unread } from "./format.ts";
import { about, horseHref, who, type Ctx } from "./scope.ts";
import { countLine, currentLine, dueLine, lastLine, noun, recordsFor, whatLine } from "./care-lines.ts";
import { grouped } from "./group.ts";
import { TOPIC_WORDS, type Topic } from "./words.ts";

/** Asks which product or shot, not just when. */
const WHAT = /\b(?:what|which) (?:shots?|vaccines?|wormer|dewormer|product|did|was|were|have)\b|\bwith what\b/i;
/** More horses than this and a card for all of them is too long to read. */
const MOST_HORSES = 20;

function cardsForTopic(ctx: Ctx, topic: Topic): Card[] {
  const { care, calendar } = ctx.records, when = askedFor(ctx.asked.period), names = who(ctx), what = noun(ctx, topic);
  /** With several horses, the sum over all of them as well. */
  const inAll = () => {
    if (care?.cut || ctx.horses.length < 2) return "";
    const counts = ctx.horses.map((h) => recordsFor(ctx, h, topic).length), sum = counts.reduce((a, b) => a + b, 0);
    return sum ? ` In all: ${plural(sum, "entry", "entries")} across ${plural(counts.filter(Boolean).length, "horse")}.` : "";
  };
  const card = (kind: string, extra: string[], asks: string, line: (h: Ctx["horses"][number]) => string, source: { failed: boolean }, part: string, end = () => ""): Card => ({
    id: `${topic}-${kind}`, words: [...TOPIC_WORDS[topic], ...extra], asks, about: about(ctx), href: horseHref(ctx, "/health"),
    text: source.failed ? unread(part) : ctx.horses.length > MOST_HORSES
      ? `There are ${ctx.horses.length} horses on your list, too many to go through here. Name the horse and I will look.`
      : `${grouped(ctx, line)}${end()}`,
  });
  // "Coggins still good, hauling Saturday": the day is not when it was done.
  const period = ctx.asked.period, begun = !period || period.start <= ctx.today;
  const out: Card[] = [];
  if (care && begun) {
    out.push(card("last", ["last", "when", "when was", "most recent", "latest", "did", "has", "had"],
      `When was the last ${what} for ${names}${when}?`, (h) => lastLine(ctx, h, topic), care, "care records"));
    out.push(card("count", ["how many", "how often", "times", "count", "all", "list", "history", "dates"],
      `How many times, and on which dates, has ${names} had a ${what}${when}?`, (h) => countLine(ctx, h, topic), care, "care records", inAll));
    if (WHAT.test(ctx.message)) {
      out.unshift(card("what", ["what", "which", "with", "product", "shots"],
        `What was used or given for the ${what} of ${names}${when}, and on which date?`, (h) => whatLine(ctx, h, topic), care, "care records"));
    }
  }
  if (calendar && (!period || (period.end >= ctx.today && covers(calendar, period.start, period.end)))) {
    out.push(card("due", ["next", "due", "when is", "when are", "due again", "coming up", "overdue", "scheduled", "booked"],
      period ? `What ${what} is due for ${names}${when}?` : ctx.named || ctx.horses.length === 1 ? `When is the next ${what} due for ${names}?` : `Which of my horses are due for a ${what}, and when is the next one for each?`, (h) => dueLine(ctx, h, topic), calendar, "calendar"));
  }
  if (care && !ctx.asked.period) {
    out.push(card("current", ["current", "up to date", "still good", "good", "expired", "expire", "valid", "behind", "overdue"],
      `Is ${names} behind on the ${what}, or is it still good? (shows the last date and the due dates on record)`, (h) => currentLine(ctx, h, topic), care, "care records"));
  }
  return out;
}

export const careCards = (ctx: Ctx): Card[] => ctx.asked.topics.flatMap((topic) => cardsForTopic(ctx, topic));
