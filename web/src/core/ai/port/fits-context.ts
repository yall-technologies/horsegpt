// Max-context guard for every call, platform and BYOK alike: refuse before sending, never truncate silently.
import type { Capabilities } from "./capabilities";

const CHARS_PER_TOKEN = 4; // estimate; same rule usage.ts uses when a provider reports no counts

export function fitsContext(chars: number, caps: Pick<Capabilities, "max_context">): boolean {
  return Math.ceil(chars / CHARS_PER_TOKEN) <= caps.max_context;
}
