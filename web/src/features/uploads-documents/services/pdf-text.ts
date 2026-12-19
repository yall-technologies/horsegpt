import "server-only";
import { inflateSync } from "node:zlib";

/** A text move this far left in the PDF means a space between words. */
const WORD_GAP = 200;

// Text out of a PDF without extra packages: inflates each content stream and reads the text-showing
// operators (Tj, TJ, ', "). Good for printed reports such as Equistat; scanned PDFs have no text layer,
// so a short result means "send the PDF itself to the model" instead.
export function pdfText(bytes: Uint8Array, maxChars = 60_000): { text: string; pages: number } {
  const buf = Buffer.from(bytes);
  const raw = buf.toString("latin1");
  const pages = (raw.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  const out: string[] = [];
  const re = /<<([^]*?)>>\s*stream\r?\n/g;
  let m: RegExpExecArray | null;
  let total = 0;
  while ((m = re.exec(raw)) && total < maxChars) {
    const start = m.index + m[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) break;
    const dict = m[1] ?? "";
    if (/\/Subtype\s*\/Image|\/FontFile|\/XRef|\/ObjStm/.test(dict)) { re.lastIndex = end; continue; }
    let data = buf.subarray(start, end);
    if (/\/FlateDecode/.test(dict)) {
      try { data = inflateSync(data); } catch { re.lastIndex = end; continue; }
    } else if (/\/Filter/.test(dict)) { re.lastIndex = end; continue; }
    const text = showText(data.toString("latin1"));
    if (text.trim()) { out.push(text); total += text.length; }
    re.lastIndex = end;
  }
  return { text: out.join("\n").slice(0, maxChars), pages };
}

function unescape(s: string): string {
  return s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, c: string) => {
    if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8));
    return ({ n: "\n", r: "", t: "\t", b: "", f: "", "(": "(", ")": ")", "\\": "\\" } as Record<string, string>)[c] ?? c;
  });
}

function showText(content: string): string {
  if (!/\bBT\b/.test(content)) return "";
  let line = "";
  const lines: string[] = [];
  const tokens = content.match(/\((?:\\.|[^\\)])*\)|\[[^\]]*\]|-?\d*\.?\d+|\/[^\s/[\]()<>]+|[A-Za-z'"*]+/g) ?? [];
  const stack: string[] = [];
  for (const t of tokens) {
    if (t === "Tj" || t === "'" || t === '"') {
      if (t !== "Tj" && line) { lines.push(line); line = ""; }
      const s = stack.at(-1);
      if (s?.startsWith("(")) line += unescape(s.slice(1, -1));
      stack.length = 0;
    } else if (t === "TJ") {
      const arr = stack.at(-1) ?? "";
      for (const part of arr.match(/\((?:\\.|[^\\)])*\)|-?\d*\.?\d+/g) ?? []) {
        if (part.startsWith("(")) line += unescape(part.slice(1, -1));
        else if (Number(part) < -WORD_GAP) line += " ";
      }
      stack.length = 0;
    } else if (t === "Td" || t === "TD") {
      const y = Number(stack.at(-1));
      if (y !== 0 && line) { lines.push(line); line = ""; } else if (line && !line.endsWith(" ")) line += " ";
      stack.length = 0;
    } else if (t === "T*" || t === "ET" || t === "Tm") {
      if (line) { lines.push(line); line = ""; }
      stack.length = 0;
    } else if (/^[A-Za-z*]+$/.test(t)) {
      stack.length = 0;
    } else {
      stack.push(t);
    }
  }
  if (line) lines.push(line);
  return lines.join("\n");
}
