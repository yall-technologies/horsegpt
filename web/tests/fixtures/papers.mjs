// Made-up papers for the reader tests: a plain picture, and PDFs that hold only pictures, as a scanner makes them.
import sharp from "sharp";

const WIDE = 850, TALL = 1100;
const jpeg = (width, height) => sharp({ create: { width, height, channels: 3, background: "#ddd" } }).jpeg().toBuffer();
export const PHOTO = await jpeg(60, 80);

/** pages: for each page, the pictures on it as [where from the bottom, how tall], out of 1100. */
async function picturePdf(pages) {
  const objects = [`<</Type/Catalog/Pages 2 0 R>>`, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i} 0 R`).join(" ")}]>>`];
  const body = [];
  let next = 3 + pages.length;
  for (const pictures of pages) {
    const drawn = [], names = [];
    for (const [from, tall] of pictures) {
      const data = await jpeg(WIDE, tall);
      names.push(`/P${next} ${next} 0 R`);
      drawn.push(`q ${WIDE} 0 0 ${tall} 0 ${from} cm /P${next} Do Q`);
      body.push([`<</Type/XObject/Subtype/Image/Width ${WIDE}/Height ${tall}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${data.length}>>`, data]);
      next++;
    }
    body.push([`<</Length ${drawn.join("\n").length}>>`, Buffer.from(drawn.join("\n"))]);
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${WIDE} ${TALL}]/Contents ${next} 0 R/Resources<</XObject<<${names.join("")}>>>>>>`);
    next++;
  }
  const parts = [Buffer.from("%PDF-1.4\n")], at = [];
  let size = parts[0].length;
  const put = (b) => { parts.push(b); size += b.length; };
  [...objects.map((o) => [o]), ...body].forEach(([head, stream], i) => {
    at.push(size);
    put(Buffer.from(`${i + 1} 0 obj${head}`));
    if (stream) { put(Buffer.from("stream\n")); put(stream); put(Buffer.from("\nendstream")); }
    put(Buffer.from("endobj\n"));
  });
  const x = size;
  put(Buffer.from(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${at.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`));
  return Buffer.concat(parts);
}

/** A scanner's PDF: every page is one whole picture, with no words. */
export const scanned = (pages) => picturePdf(Array.from({ length: pages }, () => [[0, TALL]]));
/** A page cut in two strips, as some scanners do: no one picture shows the whole paper. */
export const cutUp = () => picturePdf([[[0, TALL / 2], [TALL / 2, TALL / 2]]]);
/** A page that is empty but for a small picture at the top. */
export const logoOnly = () => picturePdf([[[1000, 100]]]);
