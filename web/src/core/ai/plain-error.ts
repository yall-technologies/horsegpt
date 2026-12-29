import { keyVerdict } from "./pool/key-check.ts";

/** What went wrong with one AI, in our own words: a short word and the answer's number. The service's own words are never
 *  kept, logged or thrown on: a service can repeat the key or the member's question in them. */
export function plainError(e: unknown): string {
  const status = (e as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === "number" ? `${keyVerdict(e)} (${status})` : keyVerdict(e);
}
