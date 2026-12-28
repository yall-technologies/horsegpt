import "server-only";
import { getResolvedPDFJS, type getDocumentProxy } from "unpdf";

// Words put on top of a printed page: filled-in form boxes, typed-on notes, stamps. pdf.js keeps them apart
// from the page's own text, so they are asked for here.

type Page = Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>["getPage"]>>;
type Note = {
  id: string; subtype: string; rect: number[]; fieldType?: string; fieldValue?: unknown;
  checkBox?: boolean; radioButton?: boolean; contentsObj?: { str?: string };
};

/** A gap this wide inside a piece of text means a space between words (the same rule as the quick reader). */
const WORD_GAP = 200;
/** Hidden notes count too: the file holds their words. */
const ALL = { intent: "any" } as const;

const squash = (s: string) => s.replace(/\s+/g, "");

/** The words drawn by each note, by the note's id. */
async function drawnWords(page: Page): Promise<Map<string, string>> {
  const { OPS } = await getResolvedPDFJS();
  const { fnArray, argsArray } = await page.getOperatorList(ALL);
  const drawn = new Map<string, string>();
  let id: string | null = null;
  fnArray.forEach((op: number, i: number) => {
    if (op === OPS.beginAnnotation) id = argsArray[i][0] as string;
    else if (op === OPS.endAnnotation) id = null;
    else if (op === OPS.showText && id) {
      const glyphs = argsArray[i][0] as (number | { unicode?: string } | null)[];
      const piece = glyphs.map((g) => (typeof g === "number" ? (g < -WORD_GAP ? " " : "") : g?.unicode ?? "")).join("");
      drawn.set(id, `${drawn.get(id) ?? ""} ${piece}`.trim());
    }
  });
  return drawn;
}

function words(note: Note, drawn: string): string {
  const value = [note.fieldValue].flat().filter((v) => typeof v === "string").join(" ");
  const said = note.subtype === "Widget" ? value : note.contentsObj?.str ?? "";
  // Boxes with one letter per square draw each letter alone: the stored words read better.
  if (!drawn || squash(drawn) === squash(said)) return said;
  if (note.subtype === "Widget" || squash(drawn).includes(squash(said))) return drawn; // what the paper shows
  return `${drawn}\n${said}`;
}

/** The words typed onto a page, top to bottom, or null when a box is ticked: the words don't say which one. */
export async function typedIn(page: Page): Promise<string[] | null> {
  const notes = ((await page.getAnnotations(ALL)) as Note[]).filter((n) => n.subtype !== "Link" && n.subtype !== "Popup");
  if (!notes.length) return [];
  const drawn = await drawnWords(page);
  const ticked = (n: Note) => (n.checkBox || n.radioButton) && ((n.fieldValue && n.fieldValue !== "Off") || drawn.get(n.id));
  if (notes.some(ticked)) return null;
  const down = (n: Note) => -(n.rect[3] ?? 0);
  return notes
    .sort((a, b) => down(a) - down(b) || (a.rect[0] ?? 0) - (b.rect[0] ?? 0))
    .map((n) => (n.checkBox || n.radioButton ? "" : words(n, drawn.get(n.id) ?? "").trim()))
    .filter(Boolean);
}
