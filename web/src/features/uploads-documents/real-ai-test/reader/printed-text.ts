import sharp, { type Sharp } from "sharp";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pdfWords } from "../../services/pdf-words";
import type { Box, Line, Part, Printed } from "./shape";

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
    const parts: Part[] = [];
    for (const w of r) {
      const last = parts.at(-1), word = { text: w.text, ...w.bbox };
      const prev = last?.words?.at(-1), tall = Math.max(w.bbox.y1 - w.bbox.y0, prev ? prev.y1 - prev.y0 : 0);
      if (last && w.bbox.x0 - last.x1 < tall * 1.3) { last.text += ` ${w.text}`; last.x1 = w.bbox.x1; last.words?.push(word); }
      else parts.push({ text: w.text, x0: w.bbox.x0, x1: w.bbox.x1, words: [word] });
    }
    return { text: r.map((w) => w.text).join(" "), parts, box: { x0: Math.min(...r.map((w) => w.bbox.x0)), y0: Math.min(...r.map((w) => w.bbox.y0)), x1: Math.max(...r.map((w) => w.bbox.x1)), y1: Math.max(...r.map((w) => w.bbox.y1)) } };
  });
}

const PAPER = { r: 255, g: 255, b: 255 };
export type Grey = { data: Buffer; width: number; height: number };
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
export function withoutRules(g: Grey): Grey {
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
  return { plain, big: await asPicture(b).jpeg({ quality: 92 }).toBuffer(), greys: [null, a, b], forReader: [plain, await asPicture(withoutRules(a)).png().toBuffer(), await asPicture(withoutRules(b)).png().toBuffer()], turn, larger: (width: number) => straight(width) };
}

/** A grainy photo can hold the text reader up for minutes, so a pass that takes too long is dropped and the reader is started again. */
const PASS_MS = 45_000;
export async function photoPasses(pics: { forReader: Buffer[] }): Promise<Printed[]> {
  const out: Printed[] = [];
  for (const p of pics.forReader) {
    const w = await reader();
    let clock: NodeJS.Timeout | undefined;
    const got = await Promise.race([w.recognize(p, { rotateAuto: true }, { blocks: true, text: false }).catch(() => null), new Promise<null>((ok) => { clock = setTimeout(() => ok(null), PASS_MS); })]);
    clearTimeout(clock);
    if (!got) { worker = undefined; void w.terminate(); out.push([]); continue; }
    out.push(asLines((got.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((q) => q.lines.flatMap((l) => l.words))).filter((x) => x.confidence > 30 && /[\p{L}\d]/u.test(x.text))
      // The text reader takes the O of October for a nought.
      .map((x) => ({ ...x, text: x.text.replace(/(^|[^\d])0(?=ct\b|ctob)/i, "$1O") }))));
  }
  return out;
}

/** One more pass for a poor photo: larger still and softened against grain; or larger with every dot made black or white. */
export async function onePassMore(pics: { larger: (width: number) => Promise<Grey> }, nth: number): Promise<{ grey: Grey; pass: Printed }> {
  const grey = await pics.larger(nth ? 2700 : 2400), soft = asPicture(withoutRules(grey)).median(3), [pass = []] = await photoPasses({ forReader: [await (nth ? soft.threshold(165) : soft).png().toBuffer()] });
  return { grey, pass };
}

/** How much of a box is dark, once the form's ruled lines are taken out: tells an empty box from words the text reader missed. */
export function inkIn(g: Grey, box: Box): number {
  const x0 = Math.max(0, Math.round(box.x0)), x1 = Math.min(g.width, Math.round(box.x1)), y0 = Math.max(0, Math.round(box.y0)), y1 = Math.min(g.height, Math.round(box.y1));
  let ink = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if ((g.data[y * g.width + x] ?? 255) < 150) ink++;
  return ink / Math.max(1, (x1 - x0) * (y1 - y0));
}

/** How many separate signs stand in a box: a third way of looking, for when one reader sees 2/14 and the other 2/4. */
export function signsIn(g: Grey, box: Box): number {
  const x0 = Math.max(0, Math.round(box.x0) - 1), x1 = Math.min(g.width, Math.round(box.x1) + 2), y0 = Math.max(0, Math.round(box.y0) - 2), y1 = Math.min(g.height, Math.round(box.y1) + 3), seen = new Set<number>(), dark = (x: number, y: number) => (g.data[y * g.width + x] ?? 255) < 130;
  let signs = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (!dark(x, y) || seen.has(y * g.width + x)) continue;
    let top = y, end = y; const todo = [[x, y]]; seen.add(y * g.width + x);
    while (todo.length) { const [p = 0, q = 0] = todo.pop() ?? []; top = Math.min(top, q); end = Math.max(end, q); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const u = p + i, v = q + j, k = v * g.width + u; if (u >= x0 && u < x1 && v >= y0 && v < y1 && !seen.has(k) && dark(u, v)) { seen.add(k); todo.push([u, v]); } } }
    if (end - top + 1 >= (box.y1 - box.y0) * 0.5) signs++;
  }
  return signs;
}

/** One small piece of the paper, made as large as the AI needs to see each letter. */
export async function cutOut(g: Grey, box: Box, how: { room: number; letter: number; size: number }): Promise<Buffer> {
  const h = Math.max(8, how.letter), side = h * how.room, up = h * Math.min(how.room, 0.45), left = Math.max(0, Math.round(box.x0 - side)), top = Math.max(0, Math.round(box.y0 - up));
  const width = Math.max(4, Math.min(g.width - left, Math.round(box.x1 + side) - left)), height = Math.max(4, Math.min(g.height - top, Math.round(box.y1 + up) - top)), grow = Math.min(1300 / width, how.size / h);
  const w = Math.max(16, Math.round(width * grow)), t = Math.max(16, Math.round(height * grow)), pad = 40;
  // A long thin strip is squeezed flat by some AIs, so the piece stands on a white sheet of an ordinary shape.
  const below = Math.max(pad, Math.round(((w + 2 * pad) / 3 - t) / 2));
  return asPicture(g).extract({ left, top, width, height }).resize({ width: w, height: t, fit: "fill" }).extend({ top: below, bottom: below, left: pad, right: pad, background: PAPER }).jpeg({ quality: 94 }).toBuffer();
}
/** Pieces side by side on one white sheet, with a wide gap, for "left or right". */
export async function sideBySide(g: Grey, boxes: [Box, Box]): Promise<Buffer> {
  const one = async (b: Box) => { const m = (b.y1 - b.y0) * 0.35, left = Math.max(0, Math.round(b.x0 - m)), top = Math.max(0, Math.round(b.y0 - m)); return asPicture(g).extract({ left, top, width: Math.min(g.width - left, Math.round(b.x1 - b.x0 + 2 * m)), height: Math.min(g.height - top, Math.round(b.y1 - b.y0 + 2 * m)) }).resize({ width: 260, height: 260, fit: "contain", background: PAPER }).png().toBuffer(); };
  const [a, b] = await Promise.all(boxes.map(one));
  return sharp({ create: { width: 900, height: 380, channels: 3, background: PAPER } }).composite([{ input: a!, left: 100, top: 60 }, { input: b!, left: 540, top: 60 }]).jpeg({ quality: 94 }).toBuffer();
}

export async function pdfPasses(bytes: Uint8Array): Promise<{ text: string; passes: Printed[] }> {
  const { text } = await pdfWords(bytes, { maxPages: 4, maxChars: 20_000, enough: 120 });
  return { text, passes: [text.split("\n").map((t) => ({ text: t.trim() })).filter((l) => l.text)] };
}
