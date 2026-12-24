// A guide's plain words, split into paragraphs, numbered steps and points. Pure, so it is unit tested.
export type Guide = { id: string; slug: string; title: string; body: string; area: string; screen_path: string | null; sort: number; published: boolean };
export type GuideBlock = { kind: "text"; text: string } | { kind: "steps" | "points"; items: string[] };

const STEP = /^\d{1,2}\.\s+/;
const POINT = /^-\s+/;

export function guideBlocks(body: string): GuideBlock[] {
  const out: GuideBlock[] = [];
  for (const line of body.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const kind = STEP.test(line) ? "steps" : POINT.test(line) ? "points" : "text";
    const last = out.at(-1);
    if (kind === "text") out.push({ kind, text: line });
    else if (last?.kind === kind) last.items.push(line.replace(STEP, "").replace(POINT, ""));
    else out.push({ kind, items: [line.replace(STEP, "").replace(POINT, "")] });
  }
  return out;
}

/** "event_producers" as people read it: "Event producers". */
export const areaWords = (area: string) => area.charAt(0).toUpperCase() + area.slice(1).replaceAll("_", " ");
