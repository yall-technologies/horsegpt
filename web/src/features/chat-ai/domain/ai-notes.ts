// What a member asked the AI to keep in mind. The database allows this many letters a note.
export const NOTE_MAX = 500;
export type AiNote = { id: string; body: string; created_at: string };
export type NoteState = { ok?: true; error?: "failed" | "full" | "off" | "empty" };

/** The newest notes that fit, as lines for the AI. Empty when there are none. */
export function notesText(notes: readonly string[], maxChars: number): string {
  const kept: string[] = [];
  let used = 0;
  for (const n of notes) {
    const line = `- ${n.replace(/\s+/g, " ").trim()}`;
    if (line.length + used > maxChars) break;
    kept.push(line);
    used += line.length;
  }
  return kept.length ? `\nThe member asked you to keep these in mind. Use them when they help, and don't repeat them back unasked:\n${kept.join("\n")}` : "";
}
