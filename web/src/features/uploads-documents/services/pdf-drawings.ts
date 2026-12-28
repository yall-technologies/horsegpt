import "server-only";
import type { PdfObject } from "./pdf-objects";

/** A box drawn in any state but "Off" is ticked. */
const TICKED = /\/AS\s*\/(?!Off\b)/;

/** The text from the "<<" at `at` to the ">>" that closes it. */
function dictAt(src: string, at: number): string {
  const re = /<<|>>/g;
  re.lastIndex = at;
  let depth = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    depth += m[0] === "<<" ? 1 : -1;
    if (depth === 0) return src.slice(at, m.index);
  }
  return "";
}

const refsIn = (s: string) => [...s.matchAll(/(\d+)\s+\d+\s+R\b/g)].map((m) => Number(m[1]));

/** What the objects say about the file's drawings, by object number.
 *  `replaced`: a later save wrote the object anew. `dropped`: only an older save of the file still points to it.
 *  `boxes`: the drawing of a form box or note. `states`: one of a box's drawings for each state, ticked and not. */
export type Drawings = {
  replaced: (o: PdfObject) => boolean; dropped: Set<number>; boxes: Set<number>; states: Set<number>; ticked: boolean;
};

export function drawingsOf(objects: readonly PdfObject[]): Drawings {
  const newest = new Map(objects.map((o) => [o.number, o]));
  const replaced = (o: PdfObject) => (newest.get(o.number)?.save ?? 0) > o.save;
  const dropped = new Set<number>(), used = new Set<number>(), boxes = new Set<number>(), states = new Set<number>();
  let ticked = false;
  for (const o of objects) {
    const refs = refsIn(o.body);
    if (replaced(o)) { for (const n of refs) dropped.add(n); continue; }
    for (const n of refs) used.add(n);
    ticked ||= TICKED.test(o.body);
    for (const m of o.body.matchAll(/\/AP\s*(?=<<)/g)) {
      const dict = dictAt(o.body, m.index + m[0].length);
      for (const n of refsIn(dict)) boxes.add(n);
      for (const s of dict.matchAll(/\/[NDR]\s*<<([^<>]*)>>/g)) for (const n of refsIn(s[1]!)) states.add(n);
    }
  }
  for (const n of used) dropped.delete(n);
  return { replaced, dropped, boxes, states, ticked };
}
