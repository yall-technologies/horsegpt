import "server-only";

// Finds its way around a PDF's numbered objects without a full reader.

/** An object as it is written in the file, up to its stream. `save`: how many times the file had been saved before it. */
export type PdfObject = { number: number; at: number; save: number; body: string };

/** Every object in the file, in the order it is written. Whatever sits inside a stream (a PDF kept in a PDF) is not one. */
export function objectsOf(raw: string): PdfObject[] {
  const found: PdfObject[] = [];
  const re = /(\d+)\s+\d+\s+obj\b|>>\s*stream(?=[\r\n])|\bendobj\b|\bstartxref\b/g;
  let open: PdfObject | undefined;
  let save = 0;
  const close = (at: number) => { if (open) open.body = raw.slice(open.at, at); open = undefined; };
  for (let m = re.exec(raw); m; m = re.exec(raw)) {
    if (m[1]) {
      close(m.index);
      open = { number: Number(m[1]), at: m.index, save, body: "" };
      found.push(open);
    } else if (m[0] === "startxref") save++;
    else if (m[0] === "endobj") close(m.index);
    else { // a stream: go on from its end
      close(m.index + 2);
      const end = raw.indexOf("endstream", re.lastIndex);
      if (end < 0) break;
      re.lastIndex = end;
    }
  }
  close(raw.length);
  return found;
}
