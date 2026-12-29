// What reminders, calendar items and goals share: how often, and which "for Dusty" words are not part of the title.
import { weekday, fmtDay } from "../../../../../../../lib/care-dates.ts";
import { datesIn, horsesIn, overlaps, type Span } from "../../../../../../core/ai/guided/index.ts";
import { Draft } from "../draft.ts";
import { everyHorse, horsesNamed } from "../horse.ts";

const EVERY_DAY_NAME = /\b(?:every|each) (?=(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b)/;
const EACH_DAY = /\b(?:every|each) (sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/;
const NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const OFTEN = /\b(?:every|each) (week|month|year)\b|\b(weekly|monthly|yearly|annually)\b/;
const ODD = /\b(?:every|each) (?:other |\d+ |two |three |four |six |few )[a-z]+|\b(?:every|each) (?:day|morning|night|evening)\b|\bdaily\b|\btwice a [a-z]+/;
const RULE: Record<string, string> = { week: "weekly", month: "monthly", year: "yearly", weekly: "weekly", monthly: "monthly", yearly: "yearly", annually: "yearly" };

export function repeatIn(draft: Draft): string | undefined {
  if (draft.find(ODD).length) draft.ask("extra", "I can only repeat weekly, monthly or yearly. Say which, or leave the repeat out.");
  // "Every friday starting this friday": the start day is said by itself, so the day name goes with "every".
  const named = draft.find(EACH_DAY)[0], start = datesIn(draft.message, draft.today, "future").find((d) => !named || !overlaps(d, named));
  if (named && start) {
    if (!draft.answers.date && NAMES[weekday(start.day)] !== named.part(1)!.low) draft.ask("date", `Every ${named.part(1)!.text}, or from ${fmtDay(start.day)} on? Say the first day.`);
    draft.take(named);
    return "weekly";
  }
  if (draft.claim(EVERY_DAY_NAME)) return "weekly";
  const hit = draft.claim(OFTEN);
  return hit ? RULE[(hit.part(1) ?? hit.part(2))!.low] : undefined;
}

/** Every horse the message names, read on the side so that the words stay free for the title. */
export function namedAside(draft: Draft) {
  return horsesNamed(new Draft({ message: draft.message, today: draft.today, horses: draft.horses, records: draft.records, answers: draft.answers }));
}

/** Claims "for Dusty (and Lucy)": the horse has its own field, so those words are not the title. */
export function cutForHorse(draft: Draft): void {
  const found = horsesIn(draft.message, draft.horses).found;
  let end = -1;
  for (const hit of found) {
    const lead = /\bfor\s+(?:me\s+(?:and|n|&)\s+)?(?:my\s+)?$/i.exec(draft.message.slice(0, hit.from));
    const joined = end >= 0 && /^\s*(?:,|and|n|&|,\s*(?:and|n))?\s*$/i.test(draft.message.slice(end, hit.from));
    const span: Span | null = lead ? { from: lead.index, to: hit.to } : joined ? { from: end, to: hit.to } : null;
    // "for Dusty's shots" is part of the title.
    if (!span || /'s$/i.test(draft.message.slice(hit.from, hit.to))) continue;
    draft.take(span);
    end = hit.to;
  }
}

/** Claims every horse name left, once the title has them. */
export const claimHorses = (draft: Draft): void => {
  const all = everyHorse(draft.message, draft.horses);
  draft.take(...all.found, ...all.unclear);
};
