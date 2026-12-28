import sharp from "sharp";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pdfWords } from "../../services/pdf-words";
import type { Line, Printed } from "./check";

// Test copy only, never merged. A plain text reader with no AI in it: the PDF's own words, or tesseract on a photo.
const need = createRequire(join(process.cwd(), "package.json"));
type Word = { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } };
type Page = { blocks: { paragraphs: { lines: { words: Word[] }[] }[] }[] | null; rotateRadians?: number | null };
type Worker = { recognize: (b: Buffer, o: object, out: object) => Promise<{ data: Page }>; setParameters: (p: object) => Promise<unknown>; terminate: () => Promise<unknown> };
let worker: Promise<Worker> | undefined;
const reader = () => (worker ??= (async () => {
  const { createWorker } = need("tesseract.js") as { createWorker: (l: string, m: number, o: object) => Promise<Worker> };
  const w = await createWorker("eng", 1, { langPath: join(dirname(need.resolve("@tesseract.js-data/eng/package.json")), "4.0.0_best_int"), cacheMethod: "none" });
  await w.setParameters({ tessedit_pageseg_mode: "11", user_defined_dpi: "150" });
  return w;
})());
export const closeReader = async () => { await (await worker)?.terminate(); worker = undefined; };

/** Words on the same height become one line, left to right, so a label stands before its value. */
function asLines(words: Word[]): Printed {
  const rows: Word[][] = [], mid = (w: Word) => (w.bbox.y0 + w.bbox.y1) / 2;
  for (const w of [...words].sort((a, b) => mid(a) - mid(b))) {
    const row = rows.at(-1), h = w.bbox.y1 - w.bbox.y0;
    if (row && Math.abs(mid(row[0]!) - mid(w)) < Math.max(h, 12) * 0.6) row.push(w); else rows.push([w]);
  }
  return rows.map((r): Line => {
    r.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    return { text: r.map((w) => w.text).join(" "), box: { x0: Math.min(...r.map((w) => w.bbox.x0)), y0: Math.min(...r.map((w) => w.bbox.y0)), x1: Math.max(...r.map((w) => w.bbox.x1)), y1: Math.max(...r.map((w) => w.bbox.y1)) } };
  });
}

/** The photo at a readable size, straightened, in the ways the passes and the closer looks use. */
export async function pictures(bytes: Uint8Array) {
  const base = sharp(Buffer.from(bytes)).rotate(), { width = 1000 } = await sharp(Buffer.from(bytes)).metadata();
  const plain = await base.clone().jpeg({ quality: 92 }).toBuffer();
  const middle = await base.clone().resize({ width: Math.min(Math.round(width * 1.5), 1800) }).greyscale().jpeg({ quality: 92 }).toBuffer();
  const big = await base.clone().resize({ width: Math.min(width * 2, 2400) }).greyscale().sharpen().jpeg({ quality: 92 }).toBuffer();
  return { plain, middle, big };
}

export async function photoPasses(pics: { plain: Buffer; middle: Buffer; big: Buffer }): Promise<Printed[]> {
  const w = await reader(), out: Printed[] = [];
  for (const p of [pics.plain, pics.middle, pics.big]) {
    const { data } = await w.recognize(p, { rotateAuto: true }, { blocks: true, text: false });
    out.push(asLines((data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((q) => q.lines.flatMap((l) => l.words))).filter((x) => x.confidence > 30 && /[\p{L}\d]/u.test(x.text))));
  }
  return out;
}

/** The part of the enlarged photo that holds these lines, with room around it. */
export async function cutOut(big: Buffer, lines: Line[]): Promise<Buffer | null> {
  const boxes = lines.flatMap((l) => (l.box ? [l.box] : [])), { width = 0, height = 0 } = await sharp(big).metadata();
  if (!boxes.length || !width) return null;
  const top = Math.max(0, Math.min(...boxes.map((b) => b.y0)) - 120), bottom = Math.min(height, Math.max(...boxes.map((b) => b.y1)) + 120);
  return bottom - top < 40 ? null : sharp(big).extract({ left: 0, top: Math.round(top), width, height: Math.round(bottom - top) }).jpeg({ quality: 94 }).toBuffer();
}

export async function pdfPasses(bytes: Uint8Array): Promise<{ text: string; passes: Printed[] }> {
  const { text } = await pdfWords(bytes, { maxPages: 4, maxChars: 20_000, enough: 120 });
  return { text, passes: [text.split("\n").map((t) => ({ text: t.trim() })).filter((l) => l.text)] };
}
