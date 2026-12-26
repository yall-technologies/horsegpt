import type { Heard } from "./recognition";

// Everything heard so far, after the words that were already in the box, never longer than the box allows.
export function heardText(before: string, heard: Heard, max: number): string {
  const said = Array.from(heard.results, (r) => r[0]?.transcript.trim() ?? "").filter(Boolean).join(" ");
  const text = [before.trimEnd(), said].filter(Boolean).join(" ");
  return max > 0 ? text.slice(0, max) : text;
}
