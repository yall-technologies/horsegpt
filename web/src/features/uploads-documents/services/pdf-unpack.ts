import "server-only";
import { constants, inflateRawSync, inflateSync } from "node:zlib";
import { Damaged } from "./pdf-damaged";

const ZLIB_HEAD_BYTES = 2;
const A85 = { first: 33, base: 85, group: 5, bytes: 4, top: 0xffffffff } as const;

function inflate(data: Buffer): Buffer {
  try { return inflateSync(data); } catch (e) {
    // Only the closing checksum is cut off: every word before it is there, so read it without one.
    if ((e as { errno?: number }).errno === constants.Z_BUF_ERROR) {
      try { return inflateRawSync(data.subarray(ZLIB_HEAD_BYTES)); } catch { /* more than the checksum is gone */ }
    }
    throw new Damaged();
  }
}

function ascii85(data: Buffer): Buffer {
  const src = data.toString("latin1").replace(/[\s\0]+/g, "").replace(/^<~/, "");
  const end = src.indexOf("~>");
  if (end < 0) throw new Damaged();
  const body = src.slice(0, end).replace(/z/g, "!!!!!");
  if (/[^!-u]/.test(body) || body.length % A85.group === 1) throw new Damaged();
  const out = Buffer.alloc(Math.ceil(body.length / A85.group) * A85.bytes);
  for (let i = 0, at = 0; i < body.length; i += A85.group, at += A85.bytes) {
    let n = 0;
    for (let k = 0; k < A85.group; k++) n = n * A85.base + ((body.charCodeAt(i + k) || A85.first + A85.base - 1) - A85.first);
    if (n > A85.top) throw new Damaged();
    out.writeUInt32BE(n, at);
  }
  return out.subarray(0, body.length - Math.ceil(body.length / A85.group));
}

function asciiHex(data: Buffer): Buffer {
  const src = data.toString("latin1").replace(/[\s\0]+/g, "");
  const end = src.indexOf(">");
  if (end < 0 || /[^0-9a-f]/i.test(src.slice(0, end))) throw new Damaged();
  return Buffer.from(src.slice(0, end) + (end % 2 ? "0" : ""), "hex");
}

const STEPS: Record<string, (data: Buffer) => Buffer> = {
  FlateDecode: inflate, ASCII85Decode: ascii85, ASCIIHexDecode: asciiHex, Fl: inflate, A85: ascii85, AHx: asciiHex,
};

/** Extra settings that change nothing for these ways of packing: none at all, or no rows to put back together. */
function plainSettings(dict: string): boolean {
  const parms = /\/(?:DecodeParms|DP)\s*(null\b|\[[^\]]*\]|<<[^>]*>>)/.exec(dict)?.[1];
  return parms !== undefined && !/\d\s+R\b/.test(parms) && !/\/Predictor\s+(?!1\b)/.test(parms);
}

/** Unpacks one stream by its dictionary. Null: packed in a way only a full PDF reader knows. Throws Damaged. */
export function unpack(data: Buffer, dict: string): Buffer | null {
  if (!/\/Filter\b/.test(dict)) return data;
  const packing = /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dict)?.[1];
  if (!packing) return null;
  let out = data;
  for (const [, name] of packing.matchAll(/\/(\w+)/g)) {
    const step = STEPS[name!];
    if (!step) return null;
    out = step(out);
  }
  // Unpacked above so that damage is noticed; undoing these extra settings is left to the full reader.
  return !/\/(DecodeParms|DP)\b/.test(dict) || plainSettings(dict) ? out : null;
}
