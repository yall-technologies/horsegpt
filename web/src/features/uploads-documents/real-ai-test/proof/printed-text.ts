import sharp, { type Sharp } from "sharp";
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
  await w.setParameters({ tessedit_pageseg_mode: "11", user_defined_dpi: "150", textord_tabfind_find_tables: "0" });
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
    // Words with a wide gap between them stand in different boxes of the paper.
    const parts: NonNullable<Line["parts"]> = [];
    for (const w of r) {
      const last = parts.at(-1);
      if (last && w.bbox.x0 - last.x1 < (w.bbox.y1 - w.bbox.y0) * 1.3) { last.text += ` ${w.text}`; last.x1 = w.bbox.x1; }
      else parts.push({ text: w.text, x0: w.bbox.x0, x1: w.bbox.x1 });
    }
    return { text: r.map((w) => w.text).join(" "), parts, box: { x0: Math.min(...r.map((w) => w.bbox.x0)), y0: Math.min(...r.map((w) => w.bbox.y0)), x1: Math.max(...r.map((w) => w.bbox.x1)), y1: Math.max(...r.map((w) => w.bbox.y1)) } };
  });
}

const PAPER = { r: 255, g: 255, b: 255 };
type Grey = { data: Buffer; width: number; height: number };
const greyOf = async (p: Sharp): Promise<Grey> => { const { data, info } = await p.greyscale().raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
const asPicture = (g: Grey) => sharp(g.data, { raw: { width: g.width, height: g.height, channels: 1 } });

/** Evens out shadow: each dot is compared with the paper around it. */
async function evenLight(bytes: Buffer, width: number): Promise<Grey> {
  const g = await greyOf(sharp(bytes).resize({ width })), around = await greyOf(asPicture(g).blur(width / 50));
  return { ...g, data: Buffer.from(g.data.map((v, i) => Math.min(255, Math.round((v * 255) / Math.max(1, around.data[i] ?? 1))))) };
}

/** How far the paper is turned, in degrees: the turn at which the lines of text stand out most. */
async function tilt(g: Grey): Promise<number> {
  const small = await asPicture(g).resize({ width: 600 }).png().toBuffer(), sharpness = async (deg: number) => {
    const t = await greyOf(sharp(small).rotate(deg, { background: PAPER })), rows = Array.from({ length: t.height }, (_, y) => { let n = 0; for (let x = 0; x < t.width; x++) if ((t.data[y * t.width + x] ?? 255) < 170) n++; return n; });
    return rows.reduce((sum, n, y) => sum + (y ? (n - (rows[y - 1] ?? 0)) ** 2 : 0), 0);
  };
  const turns = Array.from({ length: 33 }, (_, i) => (i - 16) / 2), scores = await Promise.all(turns.map(sharpness)), best = scores.indexOf(Math.max(...scores));
  return turns[best] ?? 0;
}

/** Takes out the ruled lines of a form, which stop the text reader from seeing the words in the boxes. */
function withoutRules(g: Grey): Grey {
  const { width: w, height: h } = g, out = Buffer.from(g.data), dark = (x: number, y: number) => (g.data[y * w + x] ?? 255) < 190, longest = Math.round(w / 25);
  const wipe = (len: number, across: number, at: (i: number, j: number) => [number, number]) => {
    for (let j = 0; j < across; j++) for (let i = 0, from = 0; i <= len; i++) {
      if (i < len && (dark(...at(i, j)) || (j > 0 && dark(...at(i, j - 1))))) continue;
      if (i - from >= longest) for (let k = from; k < i; k++) for (const n of [-2, -1, 0, 1]) if (j + n >= 0 && j + n < across) { const [x, y] = at(k, j + n); out[y * w + x] = 255; }
      from = i + 1;
    }
  };
  wipe(w, h, (i, j) => [i, j]); wipe(h, w, (i, j) => [j, i]);
  return { ...g, data: out };
}

/** The photo as sent, the same one evened out, straightened and larger, and two copies for the text reader. */
export async function pictures(bytes: Uint8Array) {
  const plain = await sharp(Buffer.from(bytes)).rotate().jpeg({ quality: 92 }).toBuffer(), turn = await tilt(await evenLight(plain, 1000));
  const straight = async (width: number): Promise<Grey> => { const g = await evenLight(plain, width); return turn ? greyOf(sharp(await asPicture(g).png().toBuffer()).rotate(turn, { background: PAPER })) : g; };
  const [a, b] = await Promise.all([straight(1500), straight(2000)]);
  return { plain, big: await asPicture(b).jpeg({ quality: 92 }).toBuffer(), forReader: [plain, await asPicture(withoutRules(a)).png().toBuffer(), await asPicture(withoutRules(b)).png().toBuffer()], turn };
}

export async function photoPasses(pics: { forReader: Buffer[] }): Promise<Printed[]> {
  const w = await reader(), out: Printed[] = [];
  for (const p of pics.forReader) {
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
