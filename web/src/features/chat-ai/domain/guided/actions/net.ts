// The AI as a safety net. The word gates miss ways of talking, so a message they can't place is shown to the AI:
// first what sort of thing the member wants, then which action. It still never writes a detail: code reads those.
import { fold, pick, rank, type Say } from "../pieces/index.ts";
import { asksInside } from "./asks.ts";
import { isQuestion } from "../../is-question.ts";
import { hasCareWord } from "./care-words.ts";
import { CROSSES, crossing, money, notSpent } from "./gates.ts";
import { everyHorse } from "./horse.ts";
import { backsOut, bare, doubt, isAsking } from "./order.ts";
import { theirs } from "./others.ts";
import { NONE, run, type Read, type State } from "./read-one.ts";
import type { Spec } from "./spec.ts";
import { SPECS } from "./specs/index.ts";
import { FELL_THROUGH, worries } from "./statement.ts";
import { tidy } from "./tidy.ts";
import type { ActDeps } from "./types.ts";

const LEAST_WORDS = 3;
const SORT = "What does the member want from this message?";
const WHICH = "Which of these does the member want done?";
const OTHER = "Something else, or not sure";
// Talk comes first in the list, so an AI that leans on the first line saves nothing.
const TALK = [{ id: "talk", text: "Just talking: news, thanks, a joke or a feeling, with nothing to save" }, { id: "ask", text: "Asking a question or wanting advice" }];
const GROUPS: { id: string; text: string; keys: string[] }[] = [
  { id: "past", text: "Write down something that already happened", keys: ["log_care", "log_vitals", "log_ride", "add_expense", "log_stock_use", "mark_item_done", "mark_goal_met"] },
  { id: "plan", text: "Plan or change something coming up", keys: ["add_reminder", "add_calendar_item", "move_calendar_item", "add_training_plan", "enter_show"] },
  { id: "horses", text: "Add a horse, or change, share or report one", keys: ["add_horse", "update_horse", "report_horse_missing", "share_horse_card", "follow_horse", "write_horse_story", "add_milestone"] },
  { id: "lists", text: "Change my goals, ads, saved searches or stock", keys: ["add_goal", "mark_goal_met", "set_ad_status", "post_listing", "save_market_search", "add_stock"] },
];
const POLITE = /^(?:(?:ok|okay|well|oh|and|hey|hi|hello|howdy|yo|good (?:morning|evening|night)|morning|evening|thanks?|thank (?:you|ya|u)|thx|ty|appreciate|merry|happy|bye|goodnight)\b)/;
// Questions typed without a question mark or run together: "whats he on", "whosdue", "is that any good".
const WONDERS = /^(?:now |so |and )?(?:what|who|when|where|how|why)|^(?:can|total|list|any|does|aint|ain't)\b|\b(?:how many|how much|what do|whats|is (?:that|it|this) (?:any|ok|okay|good|normal|bad|right|early|late)|ain'?t (?:that|it)|any good|any ideas?|do i|should i|huh)\b/;
const LOSS = /\b(?:died|dead|passed away|put to sleep|euthani[sz]ed?|rainbow bridge)\b|\bput (?:him|her|[a-z]+) down\b(?! (?:at|for|as|on|in)\b)/;
const HAPPENED = /\b(?:got|had|did|was|were|came|gave|given|done|threw|lost|saw|took|[a-z]{3,}ed)\b/;

// Words that must be there before the AI's pick is put on a card. Without them the member is asked first.
// An action that isn't listed can't be filled without its own words anyway.
const PROOF: Record<string, (low: string) => boolean> = {
  log_care: (low) => HAPPENED.test(low) && hasCareWord(low) && !/\b(?:update|share|send|show|pdf|copy|photos?|pictures?)\b/.test(low),
  add_expense: (low) => HAPPENED.test(low) && !notSpent(low),
  move_calendar_item: (low) => /\b(?:mov|push|bump|chang|switch|resched|postpon|delay|shift|slid)[a-z]*\b|\binstead\b|\b(?:till|until)\b/.test(low),
  add_reminder: (low) => /\b(?:remember|forget|remind|nudge|ping|holler|heads up|need to|got to|gotta|have to|alert)\b/.test(low),
  add_calendar_item: (low) => /\b(?:coming|appointment|appt|scheduled|booked|due|haul|clinic|lesson|visit|is on|is at|set for|down for)\b/.test(low),
  add_goal: (low) => /\b(?:goals?|aim(?:ing)?|shoot(?:ing)? for|working toward|target)\b/.test(low),
  add_horse: (low) => /\b(?:new|bought|got|picked up|brought home|add)\b/.test(low),
  update_horse: (low) => /\b(?:change|update|fix|correct|wrong|should (?:be|say)|supposed to be|actually|isn'?t|not)\b/.test(low),
  post_listing: (low) => /\b(?:sell|selling|sale|ad|list|listing|lease|asking|advertise)\b/.test(low),
  save_market_search: (low) => /\b(?:looking|search|watch|find|hunting|in the market|want|alert|let me know)\b/.test(low),
  report_horse_missing: (low) => /\b(?:missing|stolen|gone|got out|can'?t find|lost|loose|escaped|disappeared)\b/.test(low),
  share_horse_card: (low) => /\b(?:card|link)\b/.test(low),
  write_horse_story: (low) => /\b(?:story|bio|about)\b/.test(low),
  add_milestone: (low) => !money(low) && /\b(?:milestone|story|first|won|placed|champion)\b/.test(low),
};

/** The message as the net reads it, or null when it is not one for the net at all. */
export function forNet(raw: string, deps: ActDeps): string | null {
  const horses = deps.horses, message = horses && tidy(raw, deps.today, horses);
  if (!horses || !message) return null;
  const low = bare(message), named = everyHorse(message, horses), mine = named.found.length > 0;
  if (low.split(/\s+/).length < LEAST_WORDS || POLITE.test(fold(raw).trim()) && !mine) return null;
  if (low.includes("?") || asksInside(message) || asksInside(raw) || WONDERS.test(low) || isAsking(message) || isQuestion(message, deps.questionWords)) return null;
  if (backsOut(message) || theirs(low, mine) || worries(low) || LOSS.test(low) || FELL_THROUGH.test(low) || doubt(message)) return null;
  return message;
}

const allowedIn = (keys: string[], message: string, deps: ActDeps): Spec[] => {
  const specs = SPECS.filter((s) => keys.includes(s.key) && deps.allowed.has(s.key));
  if (specs.length <= deps.limits.most) return specs;
  // More than the list may hold: the ones whose words fit best stay.
  const best = rank(message, specs.map((s) => ({ id: s.key, words: s.words }))).map((r) => r.id);
  const place = (s: Spec) => (best.includes(s.key) ? best.indexOf(s.key) : best.length);
  return [...specs].sort((a, b) => place(a) - place(b)).slice(0, deps.limits.most);
};

/** The action the AI reads in a message the gates could not place, or null. */
export async function netKey(say: Say, raw: string, deps: ActDeps): Promise<string | null> {
  const message = forNet(raw, deps);
  if (!message) return null;
  const cross = crossing(bare(message)), list = cross ? GROUPS.map((g) => ({ ...g, keys: g.keys.filter((k) => CROSSES.has(k)) })) : GROUPS;
  const groups = list.filter((g) => allowedIn(g.keys, message, deps).length);
  const sorts = [...TALK, ...groups];
  if (!groups.length || sorts.length > deps.limits.most) return null;
  const sort = await pick(say, { message, question: SORT, choices: sorts.map(({ id, text }) => ({ id, text })), none: OTHER }, deps.words, deps.limits);
  const group = typeof sort === "object" ? groups.find((g) => g.id === sort.id) : undefined;
  if (!group) return null;
  const choices = allowedIn(group.keys, message, deps).map((s) => ({ id: s.key, text: s.asks }));
  const one = await pick(say, { message, question: WHICH, choices, none: OTHER }, deps.words, deps.limits);
  return typeof one === "object" ? one.id : null;
}

/** Reads the message as that action. A pick the words don't back up is put to the member first. */
export async function readNet(key: string, raw: string, deps: ActDeps, state: State): Promise<Read> {
  const spec = SPECS.find((s) => s.key === key && deps.allowed.has(s.key)), message = forNet(raw, deps);
  if (!spec || !message || (crossing(bare(message)) && !CROSSES.has(key))) return NONE;
  const read = await run(spec, message, deps, { ...state, net: key });
  const card = typeof read.result === "object" && "propose" in read.result;
  if (!card || state.ordered || (PROOF[key]?.(bare(message)) ?? true)) return read;
  return { result: { ask: `Do you want me to do this: ${spec.asks.charAt(0).toLowerCase()}${spec.asks.slice(1)}?` }, field: "save", key };
}

/** Which actions would have asked this very question about the message. Code only: it lets a reply find its way back. */
export async function whoAsked(raw: string, asked: string, deps: ActDeps): Promise<string[]> {
  if (!asked.trim() || !forNet(raw, deps)) return [];
  const out: string[] = [];
  for (const { key } of SPECS) {
    const { result } = await readNet(key, raw, deps, { answers: {}, ordered: false });
    if (typeof result === "object" && "ask" in result && result.ask === asked) out.push(key);
  }
  return out;
}
