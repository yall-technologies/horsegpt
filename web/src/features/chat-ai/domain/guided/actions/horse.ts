// Which horse the message means. Never guessed: none, two or an unclear name becomes a question.
import { horsesIn, describedHorses, leftOver, taken, type NamedHorse, type HorsesFound, type Span } from "../pieces/index.ts";
import { matchHorse } from "../../agent-policy.ts";
import type { Draft } from "./draft.ts";
import { FILLERS } from "./fillers.ts";

/** Words of this app that are not a horse, even when a registered name holds one. */
const APP_WORDS = ["horse", "feed", "trim", "ride", "lesson", "goal", "show", "shot", "shots", "farrier", "vet", "record", "calendar", "cash", "smart", "little"];
const POINTED = /\b(?:him|her|his|hers|he|she|my horse|the horse|that horse|the mare|the gelding|the stud|the colt|the filly|my mare|my gelding)\b/;

const DONE_TO = /\b(?:put|rode|gave|wormed|dewormed|trimmed|shod|floated|vaccinated|hauled|weighed|loped|worked|lunged|move|mark|log|report)\s+$/i;
const THEN = /^\s+(?:is|was|got|had|has|weighs|weighed)\b/i;

export const label = (h: NamedHorse): string => h.barnName?.trim() || h.name;
const MOST_TAPS = 3;
/** Only when every one fits, or the one they mean could be missing. */
const tapsFor = (horses: readonly NamedHorse[]) => (horses.length <= MOST_TAPS ? horses.map(label) : []);
const listed = (horses: readonly NamedHorse[]) => horses.map(label).join(" or ");

/** The name to hand the action: one that leads back to this horse and no other. */
export function sayName(draft: Draft, horse: NamedHorse): string {
  const rows = draft.horses.map((h) => ({ id: h.id, name: h.name, barnName: h.barnName }));
  for (const name of [horse.barnName?.trim(), horse.name]) {
    const hit = name ? matchHorse(rows, name) : null;
    if (name && hit && hit !== "many" && hit.id === horse.id) return name;
  }
  return draft.ask("horse", `I can't tell ${label(horse)} apart from another of your horses by name. Please save this from the horse's page.`);
}

/** Horses said by name, and by what they look like ("the bay mare"). */
export function everyHorse(message: string, horses: readonly NamedHorse[], used: readonly Span[] = []): HorsesFound<NamedHorse> {
  const read = horsesIn(message, horses, APP_WORDS);
  // "Put penny down": a name that is also a plain word is the horse when something was just done to it.
  const sure = read.unclear.filter((u) => u.horses.length === 1 && (DONE_TO.test(message.slice(0, u.from)) || (!message.slice(0, u.from).trim() && THEN.test(message.slice(u.to)))));
  const named = { found: [...read.found, ...sure.map((u) => ({ horse: u.horses[0]!, from: u.from, to: u.to }))], unclear: read.unclear.filter((u) => !sure.includes(u)) };
  const looks = describedHorses(message, horses, [...used, ...named.found, ...named.unclear]);
  const open = <T extends Span>(all: T[]) => all.filter((f) => !taken(f, used)).sort((a, b) => a.from - b.from);
  return { found: open([...named.found, ...looks.found]), unclear: open([...named.unclear, ...looks.unclear]) };
}

const mentions = (draft: Draft) => everyHorse(draft.message, draft.horses, draft.used);

/** The horse from the reply to "which horse?": it must name one horse and nothing else. */
function answered(draft: Draft): NamedHorse | null {
  const reply = draft.reply("horse");
  if (!reply) return null;
  const { found, unclear } = mentions(reply);
  const one = found[0];
  if (!one || unclear.length || found.length > 1) return null;
  const rest = leftOver(reply.message, found, FILLERS);
  return rest.words.length || rest.numbers.length ? null : one.horse;
}

/** Every horse the message names. An unclear name is a question. */
export function horsesNamed(draft: Draft): NamedHorse[] {
  const picked = answered(draft), { found, unclear } = mentions(draft);
  draft.take(...found, ...unclear);
  if (picked) return [picked];
  const doubt = unclear[0];
  if (doubt) draft.ask("horse", doubt.horses.length ? `Which horse do you mean by "${doubt.said}": ${listed(doubt.horses)}?` : `I don't see a horse of yours that fits "${doubt.said}". Which horse is it?`, tapsFor(doubt.horses.length ? doubt.horses : draft.horses));
  return [...new Map(found.map((f) => [f.horse.id, f.horse])).values()];
}

/** The one horse, as the name to hand the action. `required` asks when none is named. */
export function horseName(draft: Draft, required: boolean): string | undefined {
  const named = horsesNamed(draft);
  if (named.length > 1) draft.ask("horse", `I can do one horse at a time. Which one first: ${listed(named)}?`, tapsFor(named));
  const one = named[0];
  if (one) return sayName(draft, one);
  const pointed = draft.claimAll(POINTED);
  const only = draft.horses.length === 1 ? draft.horses[0] : undefined;
  if (only && pointed.some((p) => /^(?:my horse|the horse)$/.test(p.low))) return sayName(draft, only);
  if (required || pointed.length) draft.ask("horse", "Which horse is this for?", tapsFor(draft.horses));
  return undefined;
}
