// Small helpers for reading a file's bytes.
export const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
export const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

export function startsWith(b: Uint8Array, text: string, at = 0): boolean {
  if (at + text.length > b.length) return false;
  for (let i = 0; i < text.length; i++) if (b[at + i] !== text.charCodeAt(i)) return false;
  return true;
}

/** Where the text next appears in the bytes, or -1. */
export function find(b: Uint8Array, text: string, from = 0): number {
  for (let at = b.indexOf(text.charCodeAt(0), from); at !== -1; at = b.indexOf(text.charCodeAt(0), at + 1)) {
    if (startsWith(b, text, at)) return at;
  }
  return -1;
}

export function join(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
