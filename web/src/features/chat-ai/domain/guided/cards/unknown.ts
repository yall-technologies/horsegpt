// Words in the message that no card knows. A horse that is not theirs shows up here, and so does a detail no card answers.
import { fold, tokens, type Span } from "../../../../../core/ai/guided/index.ts";
import { plainWords } from "../../../../../core/ai/plain-words.ts";
import type { MyRecords } from "../records.ts";
import type { Asked } from "./ask.ts";
import { breedsIn } from "./horses.ts";
import { vendorsIn } from "./money.ts";
import { tagsIn } from "./stock.ts";
import { SUBJECT_EXTRA, VOCABULARY } from "./words.ts";

const words = (list: readonly string[]) => list.flatMap((w) => plainWords(w).trim().split(" "));
const KNOWN = new Set(words(VOCABULARY));
// Capitals, but never a horse.
const CALENDAR_WORDS = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:'s)?$/;

/** "name" = it reads like a name. "word" = some other word. null = every word is known. */
export function unknownWords(message: string, spans: readonly Span[], asked: Asked, records: MyRecords): "name" | "word" | null {
  const extra = new Set(words([
    ...asked.subjects.flatMap((s) => SUBJECT_EXTRA[s] ?? []),
    ...(asked.subjects.includes("money") ? vendorsIn(message, records.expenses?.rows ?? []) : []),
    ...(asked.subjects.includes("horses") ? breedsIn(message, records.horses.rows).flatMap((b) => [b, `${b}s`]) : []),
    ...(asked.subjects.includes("stock") ? tagsIn(message, records.stock?.rows ?? []).map((s) => s.tag) : []),
  ]));
  const used = [...spans, ...asked.spans];
  let out: "word" | null = null;
  for (const token of tokens(message)) {
    if (/^\d/.test(token.w) || used.some((s) => token.from < s.to && s.from < token.to)) continue;
    const bare = token.w.replace(/'s$/, ""), forms = [token.w, bare, bare.replace(/s$/, "")];
    if (forms.some((f) => KNOWN.has(f) || extra.has(f))) continue;
    const opens = /(?:^|[.!?])\s*$/.test(message.slice(0, token.from));
    if (!CALENDAR_WORDS.test(token.w) && ((!opens && /^\p{Lu}/u.test(message.slice(token.from))) || fold(message.slice(token.from, token.to)).endsWith("'s"))) return "name";
    out = "word";
  }
  return out;
}
