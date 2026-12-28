// Makes small PDFs for the reader tests. Everything in them is made up.
import { deflateSync } from "node:zlib";

export const stream = (body, extra = "") => {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1");
  return Buffer.concat([Buffer.from(`<< /Length ${data.length} ${extra}>>\nstream\n`), data, Buffer.from("\nendstream")]);
};
export const flate = (text) => stream(deflateSync(Buffer.from(text, "latin1")), "/Filter /FlateDecode ");
export const show = (...ops) => `BT /F1 12 Tf 72 720 Td ${ops.join(" 0 -16 Td ")} ET`;

export const PLAIN_FONT = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

/** A small, well-formed PDF. One page per content; a page may be a list of streams.
 *  `before` are extra objects written ahead of the pages (the first is number 4). `notes` go on the last page,
 *  `form` in the catalog, `drawings` are every page's named drawings. */
export function pdf(contents, { before = [], font = PLAIN_FONT, notes = "", form = "", drawings = "" } = {}) {
  const objects = [];
  const add = (body) => objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1"));
  add(`<< /Type /Catalog /Pages 2 0 R ${form ? `/AcroForm << /Fields [${form}] >>` : ""} >>`);
  add("");
  add(font);
  before.forEach(add);
  const kids = [];
  contents.forEach((content, i) => {
    const parts = [content].flat().map((c) => { add(Buffer.isBuffer(c) ? c : stream(c)); return `${objects.length} 0 R`; });
    const annots = notes && i === contents.length - 1 ? `/Annots [${notes}]` : "";
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> /XObject << ${drawings} >> >> ${annots} /Contents [${parts.join(" ")}] >>`);
    kids.push(`${objects.length} 0 R`);
  });
  objects[1] = Buffer.from(`<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`);
  let out = Buffer.from("%PDF-1.7\n", "latin1");
  const at = objects.map((body, i) => {
    const here = out.length;
    out = Buffer.concat([out, Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]);
    return here;
  });
  const xref = out.length;
  const table = at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  return new Uint8Array(Buffer.concat([out, Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)]));
}

// A real paper has plenty of other words on it, so the reader doesn't go looking for a second opinion just
// because one line went missing. Every case here sits under a heading long enough for that.
const HEADING = Array.from({ length: 8 }, (_, i) => `Sample heading line ${i + 1} of a made up laboratory paper`);
export const headed = (content) => [`BT /F1 8 Tf 72 780 Td ${HEADING.map((h) => `(${h}) Tj`).join(" 0 -9 Td ")} ET\n${content}`];
