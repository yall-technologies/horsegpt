// Word tests shared by the specs' gates, so that two actions seldom claim one message.
import { hasCareWord } from "./care-words.ts";

export const has = (low: string, pattern: RegExp): boolean => pattern.test(low);
export const planning = (low: string) => /\b(?:remind(?:er)?|calendar|schedule|book|appointment|appt)\b/.test(low);
export const moving = (low: string) => /\b(?:move|reschedule|push|bump|(?:got|was|been|is|were) (?:moved|pushed|bumped|rescheduled))\b/.test(low);
/** "Tick the arena off", "scratch that off my list": something on a list is finished. "Took his blanket off" is not. */
export const CROSSING = /\b(?:tick(?:ed)?|cross(?:ed)?|check(?:ed)?|strike|scratch) (?:(?!(?:took|take|taking|pull|pulled|cut|get|got|came|come|fell|if|whether|he|she|i|we|they)\b)[a-z0-9'-]+ ){0,8}?off\b|\b(?:tick|cross|strike|scratch|check|take) (?:[a-z0-9'-]+ ){0,8}?(?:off|from) (?:the|my|our) (?:list|calendar|to[- ]?dos?(?: list)?)\b/;
export const crossing = (low: string) => CROSSING.test(low);
/** Finishing something can only be about a calendar item or a goal. It is never a new record. */
export const CROSSES = new Set(["mark_item_done", "mark_goal_met"]);
export const marking = (low: string) => /\bmark\b/.test(low) || crossing(low);
export const spending = (low: string) => /\b(?:paid|spent(?! \d+ (?:hours?|hrs?|minutes?|mins?|days?|weeks?)\b)|expense|bill|receipt|charged|(?:wrote|cut) (?:[a-z]+ )?a ch(?:eck|eque))\b|\bput \$?\d[\d,.]* down (?:for|on)\b|\bbought\b.*[a-z] \$?\d[\d,.]*[.!\s]*$|\b(?:log|add|record) \$?\d+\.\d\d at\b|\b(?:put down|log|add|record) \$?\d[\d,.]* (?:for|on) (?!the calendar)/.test(low) || (/\bcost\b/.test(low) && !hasCareWord(low, false));
export const money = (low: string) => /\$\s?\d|\b\d[\d,.]* ?(?:dollars|bucks)\b/.test(low);
const OTHER = /\b(?:goals?|ads?|listing|saved? search|search|story|milestone|card|missing|stolen|stock|tag)\b|\bfollow\b|\bwrite\b|\btraining plan\b|\b(?:pdf|papers?|files?|photos?|pictures?|documents?|scan|copy)\b/;
const LOGS = /\b(?:log|add|save|record|put|note|enter|jot)\b/;
const OTHER_VERB = /^(?:(?:can|could|will|would) you )?(?:please )?(?:set|share|send|report|follow|post|list|make(?! a note)|check|push|take|pause|pull|withdraw|relist|write(?! down)|build|book|schedule|change|update|fix|correct|edit|mark|move|reschedule|remind)\b/;
/** The words ask for a new record, not a change to or a use of an old one. */
export const logging = (low: string) => LOGS.test(low) && !OTHER_VERB.test(low);
// Money that came in, or that someone else paid, is not the member's expense.
export const notSpent = (low: string) =>
  /\b(?:sold|sell|selling|won|winnings?|earned|received|refund(?:ed)?|rebate|deposit(?:ed)?|income|payout|paid (?:me|us)|(?:was|were|got|get|been|being) paid|got \$?\d|price|asking|budget)\b/.test(low)
  || /\b(?:he|she|they|boarder|client|customer|buyer|friend|mom|dad)\b.{0,12}\bpaid\b/.test(low);
/** Something that happened and should go on a record: not a plan, not another part of the app. */
export const pastRecord = (low: string) => !planning(low) && !moving(low) && !marking(low) && !OTHER.test(low);
export const careEvent = (low: string) => {
  const named = hasCareWord(low, false);
  // "Log Dusty's shots, paid $60" is the shots with their cost. "I paid $60 for shots" is about the money.
  const aboutMoney = spending(low) && (!named || /\bexpense\b|^(?:i |we )?(?:just )?(?:paid|spent)\b/.test(low));
  return pastRecord(low) && hasCareWord(low) && !aboutMoney && !(money(low) && !named);
};
