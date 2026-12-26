import type { Citation } from "./chat-types.ts";

// The member's own horses and pages come with every question, each with a source number. Some AIs put that number after
// general advice, so the member saw their own horse as the source for how to take a pulse. A number from that list stays
// only when the answer names that horse or page.
const TAG = /(, HorseGPT horse page| \(HorseGPT page\))$/;

/** The sources without the member's own horses and pages that the answer never names. `list` is the text they came in. */
export function withoutUnnamedOwn(citations: Citation[], list: string, answer: string): Citation[] {
  const said = answer.toLowerCase(), lines = list.split("\n");
  return citations.filter((c) => {
    const line = lines.find((l) => l.startsWith("- ") && l.includes(`[${c.id}]`));
    if (!line) return true;
    const barnName = line.slice("- ".length).split(/ \(|, | \[/)[0] ?? "";
    return [c.label.replace(TAG, ""), barnName].some((name) => name && said.includes(name.toLowerCase()));
  });
}
