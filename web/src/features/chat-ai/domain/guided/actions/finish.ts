// What no field used. A number, day or horse left over stops the action; other words go in its notes.
import { leftOver, datesIn, periodsIn, timesIn, horsesIn, taken, tokens, type Span } from "../../../../../core/ai/guided/index.ts";
import type { Draft } from "./draft.ts";
import { FILLERS } from "./fillers.ts";
import type { Args } from "./types.ts";
import type { Spec } from "./spec.ts";

// Words that may bring in another horse, or more than the one thing.
const MORE = /\b(?:both|all|every|everyone|each|too|also|other|others|them|their|as well|another|same)\b/;
// A measure left on its own means an amount was missed.
const UNIT = /\b(?:hours?|mins?|minutes?|dollars?|bucks?|degrees?|lbs?|pounds?|weeks?|months?|half|quarter|dozen|couple)\b/;
const NOT_NAMES = new Set("I I'm I've Dr Mr Mrs The A An Log Add Save Record Put Set Remind Schedule Book Mark Move Note Please Can Could Would Will Hey Hi Ok Okay Also And He She It We My".split(" "));

const stray = (draft: Draft, said: string): never => draft.ask("extra", `I'm not sure what "${said}" is for, so I haven't saved anything. Say it again with just what you want saved.`);

/** A word that looks like a name nothing explained, such as a horse that isn't on the list. */
function strangeName(draft: Draft, rest: Span[]): string | null {
  for (const span of rest) {
    const word = draft.slice(span);
    const opens = !draft.message.slice(0, span.from).trim() || /[.!?:]\s*$/.test(draft.message.slice(0, span.from));
    if (/'s$/i.test(word)) return word;
    if (/^\p{Lu}\p{Ll}/u.test(word) && !opens && !NOT_NAMES.has(word)) return word;
  }
  return null;
}

export function finish(draft: Draft, spec: Spec, args: Args): Args {
  const times = timesIn(draft.message);
  const days: Span[] = [...datesIn(draft.message, draft.today, "past"), ...periodsIn(draft.message, draft.today)];
  const day = days.find((d) => !taken(d, draft.used));
  if (day) stray(draft, draft.slice(day));
  const horses = horsesIn(draft.message, draft.horses);
  const horse = [...horses.found, ...horses.unclear].find((h) => !taken(h, draft.used));
  if (horse) stray(draft, draft.slice(horse));

  // A clock time with no field of its own may go in the notes, as it was said.
  const kept = spec.notes ? draft.used : [...draft.used];
  const rest = leftOver(draft.message, spec.notes ? [...kept, ...times] : kept, FILLERS);
  const number = rest.numbers[0];
  if (number) draft.ask("extra", `What is the ${number} for? Say it again with what it means, and I'll save it.`);
  const text = leftOver(draft.message, kept, FILLERS);
  if (!text.words.length) return args;

  const loose = tokens(draft.message).filter((t) => !taken(t, draft.used));
  const unit = UNIT.exec(text.words.join(" ").toLowerCase());
  if (unit) stray(draft, unit[0]);
  const more = MORE.exec(text.words.join(" ").toLowerCase()) ?? MORE.exec(draft.low);
  if (more) stray(draft, more[0]);
  const name = strangeName(draft, loose);
  if (name) stray(draft, name);
  // "and rocket" beside a horse, or "for rocket" when no horse was found, may be a horse.
  const beside = horses.found.some((h) => {
    const after = draft.message.slice(h.to);
    return (/^\s*(?:and|&)\s/i.test(after) || /^\s*,\s*[a-z']+\s*(?:$|[.!]|and\b)/i.test(after)) && loose.some((t) => t.from >= h.to && /^\s*(?:and|&|,)\s*$/i.test(draft.message.slice(h.to, t.from)));
  });
  if (beside) stray(draft, text.words[0]!);
  if ((spec.horseOptional && !args.horse && !args.horses) || draft.answers.horse) {
    const after = loose.find((t) => /\b(?:for|on|with)\s+(?:my\s+)?$/i.test(draft.message.slice(0, t.from)) && !FILLERS.includes(t.w));
    if (after) stray(draft, draft.slice(after));
  }
  if (!spec.notes || text.text.length > spec.notes.most) return stray(draft, text.text);
  const notes = [args[spec.notes.key], text.text].filter(Boolean).join("; ");
  return { ...args, [spec.notes.key]: notes };
}
