import type { TextStreamPart, ToolSet } from "ai";
import type { AnswerEvent } from "./answer-event.ts";
import { besideOnly, fullest } from "./kept-answer.ts";
import { pagesIn, parentsInTables } from "./pedigree-table.ts";
import { partsOf } from "./parts-of.ts";
import { isWritten, withoutLookupCode } from "./written-answer.ts";

type Pass = { fullStream: AsyncIterable<TextStreamPart<ToolSet>> };
const ERROR_CHARS = 120;

/** What one try has come to so far: the answer, what the lookups gave back, and one line for the logs without member text. */
export type Written = { wrote: boolean; outLen: number; cut: boolean; trace: string[]; text: string; looked: boolean; ownNone: boolean; missed: boolean; partly: boolean; button: boolean; given: string[] };
export const nothingYet = (): Written => ({ wrote: false, outLen: 0, cut: false, trace: [], text: "", looked: false, ownNone: false, missed: false, partly: false, button: false, given: [] });

/** A lookup that failed, found nothing or asked for more is not something an answer can rest on. */
const cameBack = (output: unknown): boolean => {
  if (output === null || output === undefined || output === "") return false;
  if (typeof output !== "object") return true;
  if (Array.isArray(output)) return output.length > 0;
  const o = output as Record<string, unknown>;
  return !("error" in o || "not_done" in o || o.found === 0);
};

/** Our own listing was read and holds nothing on this: that is an answer too. */
const foundNone = (output: unknown): boolean => (Array.isArray(output) ? output.length === 0 : (output as { found?: unknown } | null)?.found === 0);

function noteLookup(so: Written, name: string, output: unknown, beside: readonly string[], ownListings: readonly string[]): void {
  if (beside.includes(name)) return;
  if ((output as { partly?: unknown } | null)?.partly === true) so.partly = true; // it shares some words with the question: no answer to rest on
  else if (cameBack(output)) so.looked = true;
  else if (ownListings.includes(name) && foundNone(output)) so.ownNone = true;
  else so.missed = true; // a horse or rule we don't hold may still be on the web
}

/** Turns the model's pieces into what the chat shows, and keeps count in `so`. Throws when nothing came in time. */
export async function* writtenParts(so: Written, first: Pass, again: () => Promise<Pass>, stopped: () => boolean, lookups: readonly string[], beside: readonly string[], ownListings: readonly string[] = []): AsyncGenerator<AnswerEvent> {
  let raw = "", shown = "", kept = "", asked: string[] = [];
  const say = (text: string): AnswerEvent => { so.wrote = true; so.outLen += text.length; return { type: "text", text }; };
  for await (const part of partsOf(first, () => !stopped() && !isWritten(fullest(kept, raw), lookups), again)) {
    if (part.type === "start-step") {
      if (besideOnly({ text: raw, tools: asked }, beside)) kept = fullest(kept, raw);
      raw = shown = ""; asked = [];
      yield { type: "step" };
    }
    else if (part.type === "text-delta") {
      raw += part.text;
      const clean = withoutLookupCode(raw, lookups, true), text = clean.slice(shown.length);
      if (text) { shown = clean; yield say(text); }
    }
    else if (part.type === "tool-call") { asked.push(part.toolName); if (beside.includes(part.toolName)) so.button = true; yield { type: "tool", name: part.toolName }; }
    else if (part.type === "tool-result") { noteLookup(so, part.toolName, part.output, beside, ownListings); so.given.push(JSON.stringify(part.output) ?? "", ...parentsInTables(pagesIn(part.output))); yield { type: "tool-done", name: part.toolName }; }
    else if (part.type === "tool-error") { so.trace.push(`${part.toolName}:error:${String((part.error as Error)?.message ?? part.error).slice(0, ERROR_CHARS)}`); yield { type: "tool-done", name: part.toolName }; }
    else if (part.type === "finish-step") { so.cut = part.finishReason === "length"; so.trace.push(`step:${part.finishReason}`); }
    else if (part.type === "abort") {
      so.cut = true; so.trace.push("out-of-time");
      if (asked.some((name) => !beside.includes(name))) raw = ""; // "Let me look that up" before a lookup is no answer
    }
    else if (part.type === "error") throw part.error instanceof Error ? part.error : new Error(String(part.error));
  }
  if (stopped()) throw new Error("stopped");
  const last = withoutLookupCode(raw, lookups).slice(shown.length); // what was held back in case it was a lookup's name
  if (last) yield say(last);
  so.text = fullest(kept, raw);
  if (fullest(kept, raw) !== raw) { // the answer came before its button: put it back
    so.cut = false;
    yield { type: "step" };
    yield say(withoutLookupCode(kept, lookups));
  }
  else if (!isWritten(raw, lookups)) {
    if (so.cut) throw new Error("timed out before an answer");
    yield { type: "step" }; // still nothing to read: clear the screen, the chat says so in plain words
  }
}
