// One message, read as far as it can be: which action, and its details or the one question to ask. Code only.
import { asksInside } from "./asks.ts";
import { fill } from "./fill.ts";
import { CROSSES, crossing, logging } from "./gates.ts";
import { backsOut, bare, doubt, isOrder, states, toldNot } from "./order.ts";
import { everyHorse } from "./horse.ts";
import { theirs } from "./others.ts";
import { ownHead } from "./specs/write-horse-story.ts";
import { chatter, reports, FELL_THROUGH } from "./statement.ts";
import { tidy } from "./tidy.ts";
import { announces, toldDone } from "./told.ts";
import { SPECS } from "./specs/index.ts";
import type { ActDeps, ActResult, Records } from "./types.ts";
import type { Spec } from "./spec.ts";

/** `net`: the action the AI read in a message the gates could not place. */
export type State = { answers: Record<string, string>; ordered: boolean; key?: string; net?: string };
export type Read = { result: ActResult; field?: string; choices?: Candidate[]; key?: string };
export type Candidate = Spec;

// The private logs: these may be saved from a plain statement.
const SAVEABLE = new Set(["log_care", "log_vitals", "log_ride", "add_expense", "log_stock_use"]);
const ask = (field: string, text: string, taps: readonly string[] = []): Read => ({ result: { ask: text, ...(taps.length ? { taps } : {}) }, field });
export const NONE: Read = { result: "not an order" };

/** The actions the words point to, among those switched on. */
export function candidates(message: string, deps: ActDeps): Candidate[] {
  const low = bare(message), cross = crossing(low);
  const all = SPECS.filter((spec) => deps.allowed.has(spec.key) && (!cross || CROSSES.has(spec.key)) && spec.gate(low)), leads = all.filter((spec) => spec.leads);
  return leads.length ? leads : all;
}

async function records(spec: Spec, message: string, deps: ActDeps): Promise<Records | null> {
  const out: Records = { calendar: [], goals: [], ads: [], tags: [], shows: [] };
  for (const need of spec.needs ?? []) {
    const rows = await deps.load[need](message);
    if (!rows) return null;
    Object.assign(out, { [need]: rows });
  }
  return out;
}

export async function run(spec: Candidate, message: string, deps: ActDeps, state: State): Promise<Read> {
  if (!deps.horses) return { result: { say: "I couldn't read your horses just now. Try again in a minute." } };
  const rows = await records(spec, message, deps);
  if (!rows) return { result: { say: "I couldn't read your records just now. Try again in a minute." } };
  // A reply is read the same way the message is: "tmrw" is tomorrow there too.
  const answers = Object.fromEntries(Object.entries(state.answers).map(([field, said]) => [field, tidy(said, deps.today, deps.horses ?? []) ?? said]));
  const filled = fill(spec, { message, today: deps.today, horses: deps.horses, records: rows, answers });
  if ("ask" in filled) return { ...ask(filled.ask.field, filled.ask.text, filled.ask.taps), key: spec.key };
  const propose = Array.isArray(filled.args) ? filled.args.map((args) => ({ key: spec.key, args })) : { key: spec.key, args: filled.args };
  return { result: { propose }, key: spec.key };
}

/** "The water troughs got scrubbed": told as done, and every word fits one open calendar item. */
async function doneItem(message: string, deps: ActDeps, state: State): Promise<Read> {
  const item = SPECS.find((s) => s.key === "mark_item_done");
  if (!item || !deps.allowed.has(item.key) || !toldDone(message, deps.questionWords)) return NONE;
  const read = await run(item, message, deps, state);
  return typeof read.result === "object" && "propose" in read.result ? read : NONE;
}

const NOTHING: Read = { result: { say: "Okay, I haven't saved or changed anything." } };
const NOT_YOURS = "I can only save things about your own horses and money, so I haven't saved anything.";

export async function readOne(raw: string, deps: ActDeps, state: State): Promise<Read> {
  const horses = deps.horses ?? [];
  // The words of a story are the member's own: they are not tidied, and a "no" or "maybe" in them is part of it.
  const story = SPECS.find((s) => s.ownWords?.(bare(raw)) && deps.allowed.has(s.key));
  if (story && !toldNot(raw) && isOrder(ownHead(raw), deps.questionWords)) return run(story, raw, deps, state);
  const tidied = tidy(raw, deps.today, horses), message = tidied ?? raw;
  if (backsOut(message)) return toldNot(message) ? NOTHING : NONE;
  const low = bare(message);
  const named = everyHorse(message, horses), mine = named.found.length + named.unclear.filter((u) => u.horses.length).length > 0;
  const ordered = !state.ordered && (isOrder(message, deps.questionWords) || announces(message, deps.questionWords));
  if (theirs(low, mine)) return ordered ? { result: { say: NOT_YOURS } } : NONE;
  const all = candidates(message, deps);
  // A record is only made from an order when the words ask for one to be made.
  let found = all.filter((c) => !ordered || !SAVEABLE.has(c.key) || logging(low));
  if (!state.ordered && !(ordered && found.length)) {
    const saveable = all.filter((c) => SAVEABLE.has(c.key));
    const plain = states(message, deps.questionWords) && !asksInside(message) && !asksInside(raw);
    const told = saveable.filter((c) => reports(c.key, low, mine || /\b(?:everybody|everyone)\b/.test(low)));
    // Shorthand: a finished thing, plainly said, is written down. Short of that, ask; chat is left alone.
    if (told.length && plain) found = told;
    else if (saveable.length && plain && !chatter(low) && !FELL_THROUGH.test(low)) {
      const horse = named.found[0]?.horse;
      return ask("save", `Do you want me to save that${horse ? ` on ${horse.barnName || horse.name}'s record` : ""}?`);
    } else return plain || !saveable.length ? doneItem(message, deps, state) : NONE;
  }
  if (!found.length) return NONE;
  if (tidied === null) return ask("again", "You corrected yourself and I'm not sure which part to keep. Say it once more, just the way you want it.");
  const unsure = doubt(message);
  if (unsure) return ask("again", unsure);
  const chosen = found.length === 1 ? found[0] : found.find((c) => c.key === state.key);
  if (!chosen) {
    const names = found.map((c) => c.asks.toLowerCase()).join(", or ");
    return { ...ask("action", `Which should I do: ${names}?`), choices: found };
  }
  return run(chosen, message, deps, state);
}
