import "server-only";
import { checkEndpoint } from "./check-endpoint";

const MAX_HOPS = 5;
const MAX_BYTES = 40_000_000;
const REDIRECT_FROM = 300;
const REDIRECT_TO = 400;

export type PublicPage = { status: number; type: string; bytes: Uint8Array };
const NO_ANSWER: PublicPage = { status: 0, type: "", bytes: new Uint8Array() };

async function readUpTo(res: Response): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body?.getReader();
  for (let next = await reader?.read(); next && !next.done; next = await reader?.read()) {
    const part = next.value;
    size += part.length;
    if (size > MAX_BYTES) { await reader?.cancel(); return null; }
    parts.push(part);
  }
  return new Uint8Array(Buffer.concat(parts));
}

/** Reads one public https page or file. Every address it is sent on to is checked too. Status 0 means no usable answer. */
export async function readPublicPage(address: string, timeoutMs: number): Promise<PublicPage> {
  const signal = AbortSignal.timeout(timeoutMs);
  let next = address;
  try {
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const checked = await checkEndpoint(next);
      if (!checked.ok) return NO_ANSWER;
      const res = await fetch(checked.url, { redirect: "manual", signal, cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (compatible; rulebook-watch/1.0)" } });
      const to = res.headers.get("location");
      if (res.status >= REDIRECT_FROM && res.status < REDIRECT_TO && to) { next = new URL(to, checked.url).href; continue; }
      const bytes = res.ok ? await readUpTo(res) : new Uint8Array();
      return bytes ? { status: res.status, type: (res.headers.get("content-type") ?? "").replace(/;.*$/, "").trim().toLowerCase(), bytes } : NO_ANSWER;
    }
  } catch { /* no answer in time, or the line dropped */ }
  return NO_ANSWER;
}
