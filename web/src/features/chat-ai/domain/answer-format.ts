import { FOLLOW_UPS as FOLLOW } from "../../../core/ai/written-answer.ts";

// Shared by the chat route and the chat screen: how source markers and follow-up questions sit in an answer.

// Source markers look like [1] or [1, 2] (never a Markdown link "[text](url)").
const BARE_3 = 3;
const BARE_140 = 140;
export const MARKER = /\[(\d{1,3}(?:\s*,\s*\d{1,3})*)\](?!\()/g;

export function citedIds(text: string): Set<number> {
  const out = new Set<number>();
  for (const m of text.matchAll(MARKER)) for (const n of (m[1] ?? "").split(",")) out.add(Number(n.trim()));
  return out;
}

// The model ends an answer with one line: "<<follow-ups>> question one | question two | question three".

export function splitFollowUps(text: string): { body: string; followUps: string[] } {
  const at = text.indexOf(FOLLOW);
  if (at >= 0) {
    const followUps = text.slice(at + FOLLOW.length).split("|").map((q) => q.replace(/\s+/g, " ").trim())
      .filter((q) => q.length > 2 && q.length <= BARE_140).slice(0, BARE_3);
    return { body: text.slice(0, at).trimEnd(), followUps };
  }
  // While streaming, hide a marker that has only partly arrived ("<", "<<fol"...).
  const tail = text.lastIndexOf("<");
  if (tail >= 0 && FOLLOW.startsWith(text.slice(tail).trimEnd())) return { body: text.slice(0, tail).trimEnd(), followUps: [] };
  return { body: text, followUps: [] };
}
