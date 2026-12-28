import "server-only";
import { createHash } from "node:crypto";

const HEAD = 8, GROUP = 4, TAIL = 12;
const UUID_PARTS = [HEAD, GROUP, GROUP, GROUP, TAIL];

/** The same words always give the same id, so saving the same thing twice keeps one. */
export function stableRef(words: string): string {
  const hex = createHash("sha256").update(words).digest("hex");
  let at = 0;
  return UUID_PARTS.map((n) => hex.slice(at, (at += n))).join("-");
}
