import { fillPrompt } from "./fill-prompt.ts";
import type { ModelMessage } from "ai";

/** What Admin sets for the checks on an answer (settings chat_check_*, prompts chat.check_*). The same for every model. */
export type CheckRules = {
  lookUp: boolean; sources: boolean; review: boolean; reviewThinks: boolean;
  answerMs: number; leastMs: number; readMs: number; readTokens: number;
  smallestNumber: number; percentNumbers: number; nearWords: number; rewriteShare: number; promiseChars: number; namedMost: number;
  promiseWords: string; plainWords: string; parentWords: string; skipWords: string; notWords: string; remarkWords: string; keepWords: string; ruleWords: string; doseWords: string; careUnits: string; careDoses: string; careIndexes: string; careFine: string; careKeep: string; careRightAway: string; notMatched: string; notChecked: string; notRead: string;
  note: string; lookedUp: string; lookAgain: string; readAgain: string; missing: string; unproven: string; writeNow: string;
};

// The marks the software reads in the AI's second reading. They are a format, so they stay in code; the prompts name them.
export const MARKS = { ok: "OK", divider: "===", not_found: "NOT FOUND" };

export const fromSoftware = (rules: CheckRules, text: string): ModelMessage => ({ role: "user", content: fillPrompt(rules.note, { text }) });
export const writeNowNote = (rules: Pick<CheckRules, "writeNow">): ModelMessage => ({ role: "user", content: rules.writeNow });
