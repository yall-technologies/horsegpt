import "server-only";
import { getResolvedPDFJS, type getDocumentProxy } from "unpdf";
import { codesOf } from "./pdf-codes";

export type Page = Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>["getPage"]>>;

/** A gap this wide inside a piece of text means a space between words (the same rule as the quick reader). */
const WORD_GAP = 200;
/** What pdf.js calls a font it couldn't find. It draws nothing with it, and says nothing. */
const NO_FONT = "g_font_error";

/** Everything drawn on a page. `codes`: each piece of text, as the file has it. `printed`: the page's own pieces, as
 *  words. `notes`: the words drawn by each note or form box, by its id. `noFont`: some text had no font to draw it. */
export type Drawn = { codes: string[]; printed: string[]; notes: Map<string, string>; noFont: boolean };

export async function drawnOn(page: Page): Promise<Drawn> {
  const { OPS } = await getResolvedPDFJS();
  const { fnArray, argsArray } = await page.getOperatorList({ intent: "any" }); // hidden notes too: the file holds their words
  const drawn: Drawn = { codes: [], printed: [], notes: new Map(), noFont: false };
  let id: string | null = null;
  let font = "";
  fnArray.forEach((op: number, i: number) => {
    if (op === OPS.beginAnnotation) id = argsArray[i][0] as string;
    else if (op === OPS.endAnnotation) id = null;
    else if (op === OPS.setFont) font = argsArray[i][0] as string;
    else if (op === OPS.showText) {
      if (font === NO_FONT) drawn.noFont = true;
      const glyphs = argsArray[i][0] as (number | { unicode?: string } | null)[];
      const words = glyphs.map((g) => (typeof g === "number" ? (g < -WORD_GAP ? " " : "") : g?.unicode ?? "")).join("");
      drawn.codes.push(codesOf(glyphs));
      if (id) drawn.notes.set(id, `${drawn.notes.get(id) ?? ""} ${words}`.trim());
      else drawn.printed.push(words);
    }
  });
  return drawn;
}
