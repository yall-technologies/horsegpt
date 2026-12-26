import { FOLLOW_UPS } from "../../../core/ai/written-answer.ts";
import { SPARE_LINES } from "../../../core/policy/spare-lines.ts";

// Some models put notes to themselves in square brackets. A made-up source ("[tool]") tells the reader nothing, so it goes.
// "[general knowledge, not checked]" does, so it stays, said once in plain words instead of after every line.
const MADE_UP_SOURCE = /\s*\[(?:tool|search|help|no results)\](?!\()/gi;
// A source written out ("(source 102)") becomes a marker like the others.
const SOURCE_IN_WORDS = /[([]?\bsource (\d{3})\b[)\]]?/gi;
const NOT_CHECKED = /\s*\[general knowledge(?:,? not checked)?\](?!\()/gi;
// The line that starts the next questions, written with a bracket missing.
const NEXT_QUESTIONS = /^[ \t]*<{1,2}follow-ups>{1,2}/gim;
const GLUED_ON = /([^\s<])[ \t]*(<{1,2}follow-ups>{1,2})/gi; // to the end of a sentence

// A button's name written out as text ("<<open_feature>> reports", "open_feature: feature=reports") instead of asked for.
const BUTTON_AS_TEXT = /^[ \t]*(?:<<(?!follow-ups)[a-z_]+\b[^>\n]*>>|[a-z]+(?:_[a-z]+)+[:(]|feature: ?[a-z_]+[ \t]*$).*$\n?/gm;

// The same in square brackets, inside a sentence: "[open_feature: profiles]". A blank in a letter, "[first_name]", stays.
const BUTTON_IN_BRACKETS = /[ \t]*\[[a-z]+(?:_[a-z]+)+[:(][^\]\n]*\](?!\()/g;

const CODE_NAME = /`?\b[a-z]+(?:_[a-z]+)+\b`?(?!\]?\()/g;

/** The answer without a model's private tags. A screen's inside name ("video_saddle") becomes the name members see.
 *  `saidOnce` is Admin's line about general knowledge. */
export function plainTags(text: string, screens: Readonly<Record<string, { label: string }>> = {}, saidOnce: string = SPARE_LINES.chat_line_general): string {
  const named = text.replace(CODE_NAME, (name) => { const known = screens[name.replaceAll("`", "")]; return known ? `"${known.label}"` : name; });
  const clean = named.replace(GLUED_ON, "$1\n\n$2").replace(NEXT_QUESTIONS, FOLLOW_UPS).replace(BUTTON_AS_TEXT, "").replace(BUTTON_IN_BRACKETS, "").replace(MADE_UP_SOURCE, "").replace(SOURCE_IN_WORDS, "[$1]");
  const plain = clean.replace(NOT_CHECKED, "");
  if (plain === clean) return clean;
  const [body = "", ...next] = plain.split(FOLLOW_UPS);
  return [`${body.trimEnd()}\n\n${saidOnce}`, ...next].join(`\n\n${FOLLOW_UPS}`);
}
