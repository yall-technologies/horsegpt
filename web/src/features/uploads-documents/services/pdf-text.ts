import "server-only";
import { Damaged } from "./pdf-damaged";
import { drawingsOf } from "./pdf-drawings";
import { objectsOf, type PdfObject } from "./pdf-objects";
import { packedObjects } from "./pdf-packed-objects";
import type { Piece } from "./pdf-shown";
import { unpack } from "./pdf-unpack";

/** A text move this far left in the PDF means a space between words. */
const WORD_GAP = 200;

// Text out of a PDF without extra packages: inflates each content stream and reads the text-showing
// operators (Tj, TJ, ', "). Good for printed reports such as Equistat; scanned PDFs have no text layer,
// so a short result means "send the PDF itself to the model" instead.
//
// It never hands over part of a line as if it were the line. `trust` says how far the text can be relied on:
// "whole"  every piece of text in the streams was read;
// "check"  something here needs a full PDF reader (hex text, special fonts, encryption, other packing, a form,
//          typed-on notes, more text than was asked for);
// "broken" the file's text is damaged, so no reader can be sure it has all of it. The text is empty then.
//
// `shown` is every piece of text in the file as its letter codes, for checking a full reader's work (pdf-shown.ts), or
// null when the file is locked. `unopened`: some streams are packed in a way only a full reader knows. `ticked`: a box is ticked.
export type PdfText = {
  text: string; pages: number; trust: "whole" | "check" | "broken"; shown: Piece[] | null; unopened: boolean; ticked: boolean;
};

// Fonts whose bytes aren't plain letters, and words kept outside the page's own text.
const NEEDS_FULL_READER = /\/Differences\b|\/Type0\b|\/Identity-[HV]\b|\/AcroForm\b|\/FreeText\b|\/Contents\s*(\(|<(?!<))/;
// Fonts, pictures and color profiles (/N 3; a font that is named N has "0 R" after its number).
const NOT_WORDS = /\/Subtype\s*\/(Image|XML)|\/Type\s*\/(XRef|Metadata|EmbeddedFile)/;
const FONT_OR_COLORS = /\/Subtype\s*\/(Type1C|CIDFontType0C|OpenType)|\/Length1\b|\/N\s+\d+\b(?!\s+\d+\s+R)/;

const PAGE = /\/Type\s*\/Page[^s]/;

export function pdfText(bytes: Uint8Array, maxChars = 60_000): PdfText {
  const buf = Buffer.from(bytes);
  const raw = buf.toString("latin1");
  const pages = (raw.match(new RegExp(PAGE, "g")) ?? []).length;
  if (/\/Encrypt\b/.test(raw)) {
    const objects = objectsOf(raw);
    const { replaced, ticked } = drawingsOf(objects);
    const listed = objects.filter((o) => PAGE.test(o.body) && !replaced(o)).length;
    return { text: "", pages: listed, trust: "check", shown: null, unopened: true, ticked };
  }
  let check = NEEDS_FULL_READER.test(raw);
  let unopened = false;
  const objects = objectsOf(raw);
  const out: string[] = [];
  const seen: { from: PdfObject | undefined; pieces: string[] }[] = [];
  const inside: PdfObject[] = [];
  const re = />>\s*stream(?:\r\n|\n|\r)/g;
  let m: RegExpExecArray | null;
  let nth = 0;
  try {
    while ((m = re.exec(raw))) {
      const start = m.index + m[0].length;
      // This stream's own dictionary: from the start of its object, not from whatever came before it.
      while (nth + 1 < objects.length && objects[nth + 1]!.at < m.index) nth++;
      const dict = raw.slice(objects[nth]?.at ?? 0, m.index);
      const length = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)\b/.exec(dict)?.[1] ?? NaN);
      const counted = start + length;
      const after = /\s*endstream/y;
      after.lastIndex = counted;
      const end = Number.isFinite(counted) && after.test(raw) ? counted : raw.indexOf("endstream", start);
      if (end < 0) throw new Damaged();
      re.lastIndex = end;
      const holdsObjects = /\/Type\s*\/ObjStm\b/.test(dict);
      if (!holdsObjects && NOT_WORDS.test(dict)) continue;
      if (!holdsObjects && FONT_OR_COLORS.test(dict) && !drawsAnyway(buf.subarray(start, end), dict)) continue;
      const data = unpack(buf.subarray(start, end), dict)?.toString("latin1");
      if (data === undefined) { check = true; unopened = true; continue; }
      if (holdsObjects) {
        check ||= NEEDS_FULL_READER.test(data);
        const holder = objects[nth];
        if (holder) inside.push(...packedObjects(data, holder));
        continue;
      }
      const shown = showText(data);
      check ||= shown.check;
      if (shown.pieces.length) seen.push({ from: objects[nth], pieces: shown.pieces });
      if (shown.text.trim()) out.push(shown.text);
    }
  } catch (e) {
    if (e instanceof Damaged) return { text: "", pages, trust: "broken", shown: null, unopened, ticked: false };
    throw e;
  }
  const { replaced, dropped, boxes, states, ticked } = drawingsOf([...objects, ...inside].sort((a, b) => a.at - b.at));
  // Words a later save of the file took off the paper: only a full reader leaves them out.
  const old = (o: PdfObject | undefined) => !!o && (replaced(o) || dropped.has(o.number));
  check ||= seen.some(({ from }) => old(from));
  const shown = seen
    // The mark a box would have if it were ticked, or if it weren't: only one of them is on the paper.
    .filter(({ from, pieces }) => !old(from) && !(from && states.has(from.number) && pieces.join("").length <= 1))
    .flatMap(({ from, pieces }) => pieces.map((codes) => ({ codes, box: !!from && boxes.has(from.number) })));
  const rest = { pages, shown, unopened, ticked };
  const text = out.join("\n");
  // Too long to hand over in one go: a cut text is never "whole".
  if (text.length > maxChars) return { ...rest, text: "", trust: "check" };
  return { ...rest, text, trust: check ? "check" : "whole" };
}

/** Page content that only looks like a font or a color profile by its settings: clean text with text operators in it. */
function drawsAnyway(packedData: Buffer, dict: string): boolean {
  try {
    const data = unpack(packedData, dict)?.toString("latin1") ?? "";
    return !/[\x00-\x08\x0e-\x1f]/.test(data) && SHOWS_TEXT.test(data);
  } catch (e) {
    if (e instanceof Damaged) return false;
    throw e;
  }
}

const ESCAPES: Record<string, string> = { n: " ", r: " ", t: "\t", b: "", f: "" };
const CONTROL: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };
/** How many letter codes one byte holds. */
const CODES = 256;

/** `raw`: the string's letter codes, exactly as the file has them. `setting`: it belongs to a "<< >>" list, such as a language. */
type Token = { str: string; raw: string; setting?: boolean } | { hex: true; raw: string } | { list: Token[] } | { word: string };

/** Reads a string that starts at `at` (just past "("). Brackets may nest without being escaped. */
function literal(src: string, at: number): { str: string; raw: string; next: number } {
  let str = "";
  let raw = "";
  let depth = 1;
  for (let i = at; i < src.length; i++) {
    const c = src[i]!;
    if (c === "\\") {
      const digits = /[0-7]{1,3}/y;
      digits.lastIndex = i + 1;
      const octal = digits.exec(src)?.[0];
      if (octal) {
        const code = String.fromCharCode(parseInt(octal, 8) % CODES);
        str += code; raw += code; i += octal.length;
        continue;
      }
      const next = src[++i] ?? "";
      if (next === "\r") { if (src[i + 1] === "\n") i++; } // a backslash at a line's end joins the two lines
      else if (next !== "\n") { str += ESCAPES[next] ?? next; raw += CONTROL[next] ?? next; }
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return { str, raw, next: i + 1 };
    str += c === "\r" || c === "\n" ? " " : c;
    raw += c;
  }
  throw new Damaged();
}

/** Splits a content stream into strings, lists and words. Anything that doesn't close is damage. */
function tokens(src: string): { list: Token[]; inlineImage: boolean } {
  const top: Token[] = [];
  const open: Token[][] = [];
  let inlineImage = false;
  let settings = 0;
  const add = (t: Token) => (open.at(-1) ?? top).push(t);
  const word = /[^\s\0()<>[\]{}/%]*/y;
  for (let i = 0; i < src.length;) {
    const c = src[i]!;
    if (c === "(") { const s = literal(src, i + 1); add({ str: s.str, raw: s.raw, setting: settings > 0 }); i = s.next; }
    else if (c === "%") {
      const eol = /[\r\n]|$/g;
      eol.lastIndex = i;
      const end = eol.exec(src)?.index ?? src.length;
      // A remark that shows text is a line cut off by damage.
      if (SHOWS_TEXT.test(src.slice(i, end))) throw new Damaged();
      i = end;
    }
    else if (c === "<" && src[i + 1] === "<") { settings++; i += 2; }
    else if (c === ">" && src[i + 1] === ">") { settings = Math.max(0, settings - 1); i += 2; }
    else if (c === "<") {
      const end = src.indexOf(">", i);
      const digits = src.slice(i + 1, Math.max(end, i + 1)).replace(/[\s\0]+/g, "");
      if (end < 0 || /[^0-9a-f]/i.test(digits)) throw new Damaged();
      add({ hex: true, raw: Buffer.from(digits.length % 2 ? `${digits}0` : digits, "hex").toString("latin1") });
      i = end + 1;
    } else if (c === "[") { open.push([]); i++; }
    else if (c === "]") { const list = open.pop(); if (!list) throw new Damaged(); add({ list }); i++; }
    else if (c === ")" || c === ">") throw new Damaged();
    else if (/[\s\0{}]/.test(c)) i++;
    else {
      word.lastIndex = i + 1;
      const w = c + (word.exec(src)?.[0] ?? "");
      i += w.length;
      if (w === "ID") {
        // A picture written inside the page: its bytes aren't text, so step over them.
        const end = /\sEI(?=\s|$)/g;
        end.lastIndex = i;
        if (!end.exec(src)) throw new Damaged();
        i = end.lastIndex; inlineImage = true;
      } else add({ word: w });
    }
  }
  if (open.length) throw new Damaged();
  return { list: top, inlineImage };
}

type Shown = { text: string; pieces: string[]; check: boolean };

const SHOWS_TEXT = /(?:^|[\s>\])])BT(?=[\s/<[(%]|$)|[)\]>]\s*(?:Tj|TJ|'|")(?=\s|$)/;
/** Strings with nothing in this stream to show them. The operator may be in the page's next one. */
const LOOSE_TEXT = /^[\t\n\r -~]*[)\]]\s*$/;

function showText(content: string): Shown {
  // Only page content draws text; fonts, color profiles and the like are left alone.
  if (!SHOWS_TEXT.test(content)) {
    return { text: "", pieces: [], check: LOOSE_TEXT.test(content) };
  }
  const read = tokens(content);
  let check = read.inlineImage;
  let line = "";
  const lines: string[] = [];
  const pieces: string[] = [];
  const stack: Token[] = [];
  const keep = (t: Token | undefined) => {
    const parts = t && "list" in t ? t.list : [t];
    const codes = parts.map((p) => (p && "raw" in p ? p.raw : "")).join("").replace(/\0/g, "");
    if (codes) pieces.push(codes);
  };
  const show = (t: Token | undefined) => {
    if (!t) { check = true; return; } // its words sit in another stream
    if ("str" in t) { if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(t.str)) check = true; line += t.str; }
    else if ("hex" in t) check = true;
  };
  const end = () => { if (line) { lines.push(line); line = ""; } };
  for (const t of read.list) {
    const op = "word" in t && !/^([+-]?(\d+\.?\d*|\.\d+)$|\/)/.test(t.word) ? t.word : null;
    if (!op) { stack.push(t); continue; }
    if (op === "Tj" || op === "'" || op === '"') {
      if (op !== "Tj") end();
      keep(stack.at(-1));
      show(stack.at(-1));
    } else if (op === "TJ") {
      const arr = stack.at(-1);
      keep(arr);
      if (!arr) check = true;
      for (const part of arr && "list" in arr ? arr.list : []) {
        if ("word" in part) { if (Number(part.word) < -WORD_GAP) line += " "; }
        else show(part);
      }
    } else if (op === "Td" || op === "TD") {
      const move = stack.at(-1);
      if (Number(move && "word" in move ? move.word : NaN) !== 0) end();
      else if (line && !line.endsWith(" ")) line += " ";
    } else if (op === "T*" || op === "ET" || op === "Tm") end();
    stack.length = 0;
  }
  end();
  // Words left over with nothing to show them: the rest of the line is in another stream.
  const loose = stack.filter((t) => !("word" in t) && !("setting" in t && t.setting));
  if (loose.length) { check = true; loose.forEach(keep); }
  return { text: lines.join("\n"), pieces, check };
}
