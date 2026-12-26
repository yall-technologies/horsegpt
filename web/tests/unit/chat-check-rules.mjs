// The checks' values as the change file puts them in Admin, so the tests run on what the site starts with.
import { readFileSync } from "node:fs";

const file = (name) => readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), "utf8");
const sql = file("20261225139960_horsegpt_ai_answer_checks") + file("20261225139980_horsegpt_care_facts") + file("20261225139995_horsegpt_question_words");
const unquote = (s) => s.replaceAll("''", "'");
export const settings = Object.fromEntries([...sql.matchAll(/^\s+\('(\w+)', '((?:[^']|'')*)'::jsonb/gm)].map((m) => [m[1], JSON.parse(unquote(m[2]))]));
export const prompts = Object.fromEntries([...sql.matchAll(/^(?:\s+\(|select )'(chat\.\w+)', (?:1, )?\$p\$([\s\S]*?)\$p\$/gm)].map((m) => [m[1], m[2]]));

/** The saved care facts of one topic, written the way the app gives them to the AI. */
export const careFacts = (topic) => [...sql.matchAll(/^    \('((?:[^']|'')*)', '(\w+)', '((?:[^']|'')*)', 'https/gm)].map((m) => [unquote(m[1]), m[2], unquote(m[3])])
  .filter(([of]) => of === topic).map(([of, field, said]) => `- ${of} | ${field.replaceAll("_", " ")}: ${said} [1]`).join("\n");

export const RULES = {
  lookUp: settings.chat_check_lookup, sources: settings.chat_check_sources, review: settings.chat_check_review, reviewThinks: settings.chat_check_review_thinks,
  answerMs: settings.chat_answer_seconds * 1000, leastMs: settings.chat_check_least_seconds * 1000,
  smallestNumber: settings.chat_check_smallest_number, percentNumbers: settings.chat_check_percent_numbers, nearWords: settings.chat_check_near_words,
  rewriteShare: settings.chat_check_rewrite_percent / 100, promiseChars: settings.chat_check_promise_chars, namedMost: settings.chat_check_named_max,
  promiseWords: settings.chat_check_promise_words, plainWords: settings.chat_check_plain_words, parentWords: settings.chat_check_parent_words, skipWords: settings.chat_check_skip_words, notWords: settings.chat_check_not_words, remarkWords: settings.chat_check_remark_words, keepWords: settings.chat_check_keep_words, ruleWords: settings.chat_check_rule_words, doseWords: settings.chat_check_dose_words, careUnits: settings.chat_care_units, careDoses: settings.chat_care_dose_units, careIndexes: settings.chat_care_index_words, careFine: settings.chat_care_fine_words, careKeep: settings.chat_care_keep_words, careRightAway: settings.chat_care_right_away, notMatched: settings.chat_not_matched_line, notChecked: settings.chat_not_checked_line, notRead: settings.chat_not_read_line, readTokens: settings.chat_check_review_tokens, readMs: settings.chat_check_review_seconds * 1000,
  note: prompts["chat.check_note"], lookedUp: prompts["chat.check_looked_up"], lookAgain: prompts["chat.check_look_up"], readAgain: prompts["chat.check_review"],
  missing: prompts["chat.check_missing"], unproven: prompts["chat.check_unproven"], writeNow: prompts["chat.write_now"],
};

/** The lists that tell a question from an order. */
export const QUESTION_WORDS = { questionStarts: settings.chat_question_starts, orderStarts: settings.chat_order_starts, orderWords: settings.chat_order_words, hellos: settings.chat_hello_words };
