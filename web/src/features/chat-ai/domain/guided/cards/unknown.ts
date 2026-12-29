// Words in the message that no card knows. A horse that is not theirs shows up here, and so does a detail no card answers.
import { fold, looseTimes, taken, tokens, type Span } from "../pieces/index.ts";
import { plainWords } from "../../../../../core/ai/plain-words.ts";
import type { MyRecords } from "../records.ts";
import type { Asked } from "./ask.ts";
import { breedsIn } from "./horses.ts";
import { narrowIn, vendorsIn } from "./money.ts";
import { mentioned } from "./search.ts";
import { tagsIn } from "./stock.ts";
import { SUBJECT_EXTRA, VOCABULARY } from "./words.ts";

const words = (list: readonly string[]) => list.flatMap((w) => plainWords(w).trim().split(" "));
const KNOWN = new Set(words(VOCABULARY));
// Capitals, but never a horse.
const CALENDAR_WORDS = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:'s)?$/;
/** "Spring shots" and "fall worming" are what people call them. */
const BY_SEASON = /\b(spring|fall|winter|summer) (?:[a-z]+ )?(?:shots?|vaccines?|worming)\b/i;

/** `name` = one of them reads like a name. `words` = every word no card knows, as typed but small. */
export function unknownWords(message: string, spans: readonly Span[], asked: Asked, records: MyRecords): { name: boolean; words: string[] } {
  const season = BY_SEASON.exec(message)?.[1];
  const extra = new Set(words([
    ...asked.subjects.flatMap((s) => SUBJECT_EXTRA[s] ?? []),
    ...(asked.subjects.includes("money") ? [...vendorsIn(message, records.expenses?.rows ?? []), ...narrowIn(message)] : []),
    ...(asked.subjects.includes("horses") ? breedsIn(message, records.horses.rows).flatMap((b) => [b, `${b}s`]) : []),
    ...(asked.subjects.includes("stock") ? tagsIn(message, records.stock?.rows ?? []).map((s) => s.tag) : []),
    ...(asked.compares ? ["more", "less", "fewer", "than", "compare", "compared"] : []),
    ...(season ? [season] : []),
  ]));
  const used = [...spans, ...asked.spans];
  let name = false;
  const out: string[] = [];
  for (const token of tokens(message)) {
    // A single letter ("the Cross T") says nothing by itself.
    if (token.w.length < 2 || /^\d/.test(token.w) || used.some((s) => token.from < s.to && s.from < token.to)) continue;
    const bare = token.w.replace(/'s$/, ""), forms = [token.w, bare, bare.replace(/s$/, "")];
    if (forms.some((f) => KNOWN.has(f) || extra.has(f))) continue;
    const opens = /(?:^|[.!?])\s*$/.test(message.slice(0, token.from));
    if (!CALENDAR_WORDS.test(token.w) && ((!opens && /^\p{Lu}/u.test(message.slice(token.from))) || fold(message.slice(token.from, token.to)).endsWith("'s"))) name = true;
    out.push(bare);
  }
  return { name, words: out };
}

/** Does a word look like a day or a stretch of time that nothing read? An answer would leave that time out.
 *  A horse's name or a word their own records use ("Nighthawk") is no time. */
export const strayTime = (message: string, spans: readonly Span[], records: MyRecords): boolean =>
  looseTimes(message).some((t) => !taken(t, spans) && !mentioned(records, t.w));
