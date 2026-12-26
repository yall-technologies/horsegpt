import "server-only";
import { liveNumbers, liveSwitch, liveText } from "@core/policy/live";
import type { CheckRules } from "./check-rules";
import { promptText } from "./prompts";

const MS = 1000;
const PERCENT = 100;

export async function liveCheckRules(): Promise<CheckRules> {
  const [n, lookUp, sources, review, reviewThinks, promiseWords, plainWords, parentWords, skipWords, notWords, remarkWords, keepWords, ruleWords, doseWords, careUnits, careDoses, careIndexes, careFine, careKeep, careRightAway, notMatched, notChecked, notRead, note, lookedUp, lookAgain, readAgain, missing, unproven, writeNow] = await Promise.all([
    liveNumbers(["chat_answer_seconds", "chat_check_least_seconds", "chat_check_review_seconds", "chat_check_review_tokens", "chat_check_smallest_number", "chat_check_percent_numbers", "chat_check_near_words", "chat_check_rewrite_percent", "chat_check_promise_chars", "chat_check_named_max"] as const),
    liveSwitch("chat_check_lookup"), liveSwitch("chat_check_sources"), liveSwitch("chat_check_review"), liveSwitch("chat_check_review_thinks"),
    liveText("chat_check_promise_words"), liveText("chat_check_plain_words"), liveText("chat_check_parent_words"), liveText("chat_check_skip_words"), liveText("chat_check_not_words"), liveText("chat_check_remark_words"), liveText("chat_check_keep_words"), liveText("chat_check_rule_words"), liveText("chat_check_dose_words"), liveText("chat_care_units"), liveText("chat_care_dose_units"), liveText("chat_care_index_words"), liveText("chat_care_fine_words"), liveText("chat_care_keep_words"), liveText("chat_care_right_away"), liveText("chat_not_matched_line"), liveText("chat_not_checked_line"), liveText("chat_not_read_line"),
    promptText("chat.check_note"), promptText("chat.check_looked_up"), promptText("chat.check_look_up"), promptText("chat.check_review"),
    promptText("chat.check_missing"), promptText("chat.check_unproven"), promptText("chat.write_now"),
  ]);
  return {
    lookUp, sources, review, reviewThinks, answerMs: n.chat_answer_seconds * MS, leastMs: n.chat_check_least_seconds * MS, readMs: n.chat_check_review_seconds * MS, readTokens: n.chat_check_review_tokens,
    smallestNumber: n.chat_check_smallest_number, percentNumbers: n.chat_check_percent_numbers, nearWords: n.chat_check_near_words,
    rewriteShare: n.chat_check_rewrite_percent / PERCENT, promiseChars: n.chat_check_promise_chars, namedMost: n.chat_check_named_max,
    promiseWords, plainWords, parentWords, skipWords, notWords, remarkWords, keepWords, ruleWords, doseWords, careUnits, careDoses, careIndexes, careFine, careKeep, careRightAway, notMatched, notChecked, notRead, note, lookedUp, lookAgain, readAgain, missing, unproven, writeNow,
  };
}
