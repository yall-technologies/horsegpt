import { esc } from "../../../../lib/care-share.ts";

// The parts under a shared report that a visitor can use: its photos and papers, and a note back. Plain HTML, no scripts. Pure,
// unit-tested in tests/unit/horse-health-links.test.mjs.
export const NOTE_MAX = 3000, NAME_MAX = 80, CLINIC_MAX = 120, LEAST = 2;
export type VisitorNote = { name: string; clinic: string; body: string };

export function filesHtml(labels: string[]): string {
  if (!labels.length) return "";
  return `<section><h2>Photos and papers</h2><ul>${labels.map((l, i) => `<li><a href="?file=${i}" target="_blank" rel="noopener noreferrer">${esc(l)}</a></li>`).join("")}</ul></section>`;
}
export function noteHtml(problem = "", typed: VisitorNote = { name: "", clinic: "", body: "" }): string {
  return `<section class="np"><h2>Send a note back</h2><p class="m">It goes to the person who shared this. They read it before it goes on the horse's record.</p>${problem ? `<p role="alert"><strong>${esc(problem)}</strong></p>` : ""}
<form method="post"><label>Your name<input name="name" required minlength="${LEAST}" maxlength="${NAME_MAX}" autocomplete="name" value="${esc(typed.name)}"></label>
<label>Clinic or business (optional)<input name="clinic" maxlength="${CLINIC_MAX}" autocomplete="organization" value="${esc(typed.clinic)}"></label>
<label>Your note<textarea name="note" required minlength="${LEAST}" maxlength="${NOTE_MAX}" rows="6">${esc(typed.body)}</textarea></label><button type="submit">Send the note</button></form></section>`;
}
/** What a visitor typed, or null when a part they must fill in is missing. */
export function readNote(f: FormData): { note: VisitorNote; ok: boolean } {
  const text = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  const note = { name: text("name", NAME_MAX), clinic: text("clinic", CLINIC_MAX), body: text("note", NOTE_MAX) };
  return { note, ok: note.name.length >= LEAST && note.body.length >= LEAST };
}
export const messagePage = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title></head><body style="font:18px/1.5 system-ui,sans-serif;max-width:600px;margin:40px auto;padding:0 16px;color:#1c1a16"><h1>${esc(title)}</h1><p>${esc(body)}</p></body></html>`;
