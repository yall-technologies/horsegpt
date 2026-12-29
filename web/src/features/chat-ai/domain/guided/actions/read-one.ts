// One message, read as far as it can be: which action, and its details or the one question to ask. Code only.
import { fill } from "./fill.ts";
import { logging } from "./gates.ts";
import { backsOut, bare, doubt, isOrder, states } from "./order.ts";
import { SPECS } from "./specs/index.ts";
import { PAGES, type PageAction } from "./specs/pages.ts";
import type { ActDeps, ActResult, Records } from "./types.ts";
import type { Spec } from "./spec.ts";

export type State = { answers: Record<string, string>; ordered: boolean; key?: string };
export type Read = { result: ActResult; field?: string; choices?: Candidate[]; key?: string };
export type Candidate = Spec | PageAction;

const SAVEABLE = new Set(["log_care", "log_vitals", "log_ride", "add_expense"]);
const ask = (field: string, text: string): Read => ({ result: { ask: text }, field });
const NONE: Read = { result: "not an order" };

/** The actions the words point to, among those switched on. */
export function candidates(message: string, deps: ActDeps): Candidate[] {
  const low = bare(message);
  const pages = PAGES.filter((p) => deps.allowed.has(p.key) && p.gate(low));
  if (pages.length) return pages;
  return SPECS.filter((spec) => deps.allowed.has(spec.key) && spec.gate(low));
}

async function records(spec: Spec, deps: ActDeps): Promise<Records | null> {
  const out: Records = { calendar: [], goals: [], ads: [], tags: [] };
  for (const need of spec.needs ?? []) {
    const rows = await deps.load[need]();
    if (!rows) return null;
    Object.assign(out, { [need]: rows });
  }
  return out;
}

async function run(spec: Candidate, message: string, deps: ActDeps, state: State): Promise<Read> {
  if ("say" in spec) return { result: { say: spec.say, link: spec.link }, key: spec.key };
  if (!deps.horses) return { result: { say: "I couldn't read your horses just now. Try again in a minute." } };
  const rows = await records(spec, deps);
  if (!rows) return { result: { say: "I couldn't read your records just now. Try again in a minute." } };
  const filled = fill(spec, { message, today: deps.today, horses: deps.horses, records: rows, answers: state.answers });
  if ("ask" in filled) return { ...ask(filled.ask.field, filled.ask.text), key: spec.key };
  return { result: { propose: { key: spec.key, args: filled.args } }, key: spec.key };
}

export async function readOne(message: string, deps: ActDeps, state: State): Promise<Read> {
  if (backsOut(message)) return NONE;
  const ordered = !state.ordered && isOrder(message, deps.questionWords);
  // A record is only made when the words ask for one to be made.
  const found = candidates(message, deps).filter((c) => !ordered || !SAVEABLE.has(c.key) || logging(bare(message)));
  if (!state.ordered && !ordered) {
    const saveable = found.find((c) => SAVEABLE.has(c.key));
    if (!saveable || !states(message, deps.questionWords)) return NONE;
    const horse = deps.horses?.find((h) => [h.barnName, h.name].some((n) => n && message.toLowerCase().includes(n.toLowerCase())));
    return ask("save", `Do you want me to save that${horse ? ` on ${horse.barnName || horse.name}'s record` : ""}?`);
  }
  if (!found.length) return NONE;
  const unsure = doubt(message);
  if (unsure) return ask("again", unsure);
  const chosen = found.length === 1 ? found[0] : found.find((c) => c.key === state.key);
  if (!chosen) {
    const names = found.map((c) => c.asks.toLowerCase()).join(", or ");
    return { ...ask("action", `Which should I do: ${names}?`), choices: found };
  }
  return run(chosen, message, deps, state);
}
