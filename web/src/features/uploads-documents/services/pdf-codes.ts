import "server-only";

const BYTE = 256;

/** The letter codes of one drawn piece of text, written the way the file has them. The empty byte that pads two-byte
 *  fonts is left out, here and in the quick reader (pdf-text.ts). */
export function codesOf(glyphs: readonly unknown[]): string {
  let out = "";
  for (const g of glyphs) {
    const drawn = g as { originalCharCode?: number } | null;
    let bytes = "";
    for (let code = drawn?.originalCharCode ?? 0; code > 0; code = Math.floor(code / BYTE)) bytes = String.fromCharCode(code % BYTE) + bytes;
    out += bytes;
  }
  return out.replace(/\0/g, "");
}
