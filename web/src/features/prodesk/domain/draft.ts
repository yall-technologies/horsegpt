import { NOTE_KEYS, type Notes } from "./visit-item.ts";

/** The AI's reply as the four boxes, or nothing when it isn't the shape asked for. */
export function draftNotes(reply: string): Notes | null {
  const body = /\{[\s\S]*\}/.exec(reply)?.[0];
  if (!body) return null;
  try {
    const raw: unknown = JSON.parse(body);
    if (!raw || typeof raw !== "object") return null;
    const got = raw as Record<string, unknown>;
    const notes: Notes = { owner_said: "", found: "", means: "", plan: "" };
    for (const k of NOTE_KEYS) { const v = got[k]; if (typeof v === "string") notes[k] = v.trim(); }
    return NOTE_KEYS.some((k) => notes[k]) ? notes : null;
  } catch {
    return null;
  }
}
