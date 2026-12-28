import { spotName } from "../../domain/scorecard";
import type { MarkPart, RunMark } from "../../domain/run-types";

export const PART_WORDS: Record<MarkPart, string> = { nose: "Horse's nose", leg: "Rider's leg", hip: "Horse's hip" };

/** Each crossing as words and a time: into the run when the start is known, else in the video. */
export function crossingLines(marks: RunMark[], startMs: number | null, turnWord: string) {
  return marks.map((m) => {
    const inRun = startMs !== null && m.at_ms >= startMs;
    return {
      key: m.part + m.spot, at: m.at_ms, hand: m.how === "hand", spot: spotName(m.spot, turnWord), part: PART_WORDS[m.part],
      text: `${spotName(m.spot, turnWord)}, ${PART_WORDS[m.part].toLowerCase()}`, ms: inRun ? m.at_ms - startMs : m.at_ms, from: inRun ? "into the run" : "in the video",
    };
  });
}
