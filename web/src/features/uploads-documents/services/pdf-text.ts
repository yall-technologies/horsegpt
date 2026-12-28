import "server-only";
import { Damaged } from "./pdf-damaged";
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
export type PdfText = { text: string; pages: number; trust: "whole" | "check" | "broken" };

// Fonts whose bytes aren't plain letters, and words kept outside the page's own text.
const NEEDS_FULL_READER = /\/Differences\b|\/Type0\b|\/Identity-[HV]\b|\/AcroForm\b|\/FreeText\b|\/Contents\s*(\(|<(?!<))/;
// Fonts, pictures and color profiles (/N 3; a font that is named N has "0 R" after its number).
const NOT_WORDS = /\/Subtype\s*\/(Image|Type1C|CIDFontType0C|OpenType|XML)|\/Type\s*\/(XRef|Metadata|EmbeddedFile)|\/Length1\b|\/N\s+\d+\b(?!\s+\d+\s+R)/;

export function pdfText(bytes: Uint8Array, maxChars = 60_000): PdfText {
  const buf = Buffer.from(bytes);
  const raw = buf.toString("latin1");
  const pages = (raw.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  if (/\/Encrypt\b/.test(raw)) return { text: "", pages, trust: "check" };
  let check = NEEDS_FULL_READER.test(raw);
  const objects = [...raw.matchAll(/\d\s+obj\b/g)].map((o) => o.index);
  const out: string[] = [];
  const re = />>\s*stream(?:\r\n|\n|\r)/g;
  let m: RegExpExecArray | null;
  let total = 0;
  let nth = 0;
  try {
    while ((m = re.exec(raw)) && total <= maxChars) {
      const start = m.index + m[0].length;
      // This stream's own dictionary: from the start of its object, not from whatever came before it.
      while (nth + 1 < objects.length && objects[nth + 1]! < m.index) nth++;
      const dict = raw.slice(objects[nth] ?? 0, m.index);
      const length = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)\b/.exec(dict)?.[1] ?? NaN);
      const counted = start + length;
      const after = /\s*endstream/y;
      after.lastIndex = counted;
      const end = Number.isFinite(counted) && after.test(raw) ? counted : raw.indexOf("endstream", start);
      if (end < 0) throw new Damaged();
      re.lastIndex = end;
      const packedObjects = /\/Type\s*\/ObjStm\b/.test(dict);
      if (!packedObjects && NOT_WORDS.test(dict)) continue;
      const data = unpack(buf.subarray(start, end), dict);
      if (!data) { check = true; continue; }
      if (packedObjects) { check ||= NEEDS_FULL_READER.test(data.toString("latin1")); continue; }
      const shown = showText(data.toString("latin1"));
      check ||= shown.check;
      if (shown.text.trim()) { out.push(shown.text); total += shown.text.length; }
    }
  } catch (e) {
    if (e instanceof Damaged) return { text: "", pages, trust: "broken" };
    throw e;
  }
  const text = out.join("\n");
  // Too long to hand over in one go: a cut text is never "whole".
  if (text.length > maxChars) return { text: "", pages, trust: "check" };
  return { text, pages, trust: check ? "check" : "whole" };
}

const ESCAPES: Record<string, string> = { n: " ", r: " ", t: "\t", b: "", f: "" };

type Token = { str: string } | { hex: true } | { list: Token[] } | { word: string };

/** Reads a string that starts at `at` (just past "("). Brackets may nest without being escaped. */
function literal(src: string, at: number): { str: string; next: number } {
  let str = "";
  let depth = 1;
  for (let i = at; i < src.length; i++) {
    const c = src[i]!;
    if (c === "\\") {
      const digits = /[0-7]{1,3}/y;
      digits.lastIndex = i + 1;
      const octal = digits.exec(src)?.[0];
      if (octal) { str += String.fromCharCode(parseInt(octal, 8)); i += octal.length; continue; }
      const next = src[++i] ?? "";
      if (next === "\r") { if (src[i + 1] === "\n") i++; } // a backslash at a line's end joins the two lines
      else if (next !== "\n") str += ESCAPES[next] ?? next;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return { str, next: i + 1 };
    str += c === "\r" || c === "\n" ? " " : c;
  }
  throw new Damaged();
}

/** Splits a content stream into strings, lists and words. Anything that doesn't close is damage. */
function tokens(src: string): { list: Token[]; inlineImage: boolean } {
  const top: Token[] = [];
  const open: Token[][] = [];
  let inlineImage = false;
  const add = (t: Token) => (open.at(-1) ?? top).push(t);
  const word = /[^\s\0()<>[\]{}/%]*/y;
  for (let i = 0; i < src.length;) {
    const c = src[i]!;
    if (c === "(") { const s = literal(src, i + 1); add({ str: s.str }); i = s.next; }
    else if (c === "%") { const eol = src.slice(i).search(/[\r\n]/); i = eol < 0 ? src.length : i + eol; }
    else if (c === "<" && src[i + 1] === "<") i += 2;
    else if (c === ">" && src[i + 1] === ">") i += 2;
    else if (c === "<") {
      const end = src.indexOf(">", i);
      if (end < 0 || /[^0-9a-fA-F\s]/.test(src.slice(i + 1, end))) throw new Damaged();
      add({ hex: true }); i = end + 1;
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

function showText(content: string): { text: string; check: boolean } {
  // Only page content draws text; fonts, color profiles and the like are left alone.
  if (!/(^|[\s>\])])BT(?=[\s/<[(%]|$)/.test(content) && !/[)\]>]\s*(Tj|TJ|'|")(?=\s|$)/.test(content)) return { text: "", check: false };
  const read = tokens(content);
  let check = read.inlineImage;
  let line = "";
  const lines: string[] = [];
  const stack: Token[] = [];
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
      show(stack.at(-1));
    } else if (op === "TJ") {
      const arr = stack.at(-1);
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
  if (stack.some((t) => !("word" in t))) check = true;
  return { text: lines.join("\n"), check };
}
