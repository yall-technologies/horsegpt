"use client";
import { HEX_RADIX, MS_PER_DAY } from "../config/units";
import type { Memory, Place } from "./pieces";

const PREFIX = "horsegpt-upload:";
type Kept = Place & { at: number };

async function nameOf(parts: (string | number)[]): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  return PREFIX + Array.from(new Uint8Array(d), (b) => b.toString(HEX_RADIX).padStart(2, "0")).join("");
}
function read(key: string): Kept | null {
  try { // storage keeps an unfinished upload for a day
    const kept = JSON.parse(localStorage.getItem(key) ?? "null") as Kept | null;
    if (kept && Date.now() - kept.at < MS_PER_DAY) return kept;
    localStorage.removeItem(key);
  } catch { /* storage is off: the upload just can't be carried on after a reload */ }
  return null;
}

/** Remembers on this device where an unfinished upload stopped, by a fingerprint of who and which file (never its name). */
export async function uploadMemory(who: (string | number)[], onlyPath?: string): Promise<Memory> {
  const key = await nameOf(who);
  return {
    get: async () => { const k = read(key); return k && (!onlyPath || k.path === onlyPath) ? { url: k.url, path: k.path } : null; },
    set: async (p) => {
      try {
        for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) read(k);
        localStorage.setItem(key, JSON.stringify({ ...p, at: Date.now() } satisfies Kept));
      } catch { /* storage is off or full */ }
    },
    clear: async () => { try { localStorage.removeItem(key); } catch { /* storage is off */ } },
  };
}
