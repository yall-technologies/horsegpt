import "server-only";
import type { Drawn, Page } from "./pdf-drawn";

// Words put on top of a printed page: filled-in form boxes, typed-on notes, stamps. pdf.js keeps them apart
// from the page's own text, so they are asked for here.

type Note = {
  id: string; subtype: string; rect: number[]; fieldType?: string; fieldValue?: unknown;
  checkBox?: boolean; radioButton?: boolean; contentsObj?: { str?: string };
};

/** `ticked`: a box is ticked, and the words can't say which one. */
export type TypedIn = { words: string[]; ticked: boolean };

const squash = (s: string) => s.replace(/\s+/g, "");

function words(note: Note, drawn: string): string {
  if (note.subtype === "Link" || note.subtype === "Popup") return drawn;
  const value = [note.fieldValue].flat().filter((v) => typeof v === "string").join(" ");
  const said = note.subtype === "Widget" ? value : note.contentsObj?.str ?? "";
  // Boxes with one letter per square draw each letter alone: the stored words read better.
  if (!drawn || squash(drawn) === squash(said)) return said;
  if (note.subtype === "Widget" || squash(drawn).includes(squash(said))) return drawn; // what the paper shows
  return `${drawn}\n${said}`;
}

/** The words typed onto a page, top to bottom, and whether a box is ticked. */
export async function typedIn(page: Page, drawn: Drawn["notes"]): Promise<TypedIn> {
  const notes = (await page.getAnnotations({ intent: "any" })) as Note[];
  const tickBox = (n: Note) => n.checkBox || n.radioButton;
  const ticked = notes.some((n) => tickBox(n) && ((n.fieldValue && n.fieldValue !== "Off") || drawn.get(n.id)));
  const down = (n: Note) => -(n.rect[3] ?? 0);
  const listed = notes
    .sort((a, b) => down(a) - down(b) || (a.rect[0] ?? 0) - (b.rect[0] ?? 0))
    .map((n) => (tickBox(n) ? "" : words(n, drawn.get(n.id) ?? "").trim()));
  // Drawn, but on a kind of note pdf.js doesn't list.
  const known = new Set(notes.map((n) => n.id));
  const others = [...drawn].filter(([id]) => !known.has(id)).map(([, w]) => w);
  return { words: [...listed, ...others].filter(Boolean), ticked };
}
