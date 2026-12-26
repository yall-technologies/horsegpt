import { feedLineWords } from "../../../../lib/feed-deep.ts";
import { TIME_LABEL, type BoardRow } from "../../../../lib/barn-shared.ts";
import { dots } from "./say.ts";

type Job = { label: string; days: string; time: string; minutes: number | null; note: string | null };
type Sheet = { handling: string | null; gear: string | null; feeds: readonly BoardRow[]; jobs: readonly Job[] };
export type ShareTable = { key: string; label: string; columns: string[]; rows: string[][] };

/** What a clinic or the next barn needs to look after a horse. Nobody's name, no stall and no whiteboard note goes along. */
export function shareTables({ handling, gear, feeds, jobs }: Sheet): ShareTable[] {
  const care = [["How to handle it", handling], ["Wears outside", gear]].filter((r): r is string[] => Boolean(r[1]));
  return [
    { key: "feed", label: "What it eats", columns: ["Feeding", "What", "Note"], rows: feeds.map((f) => [TIME_LABEL[f.time] ?? f.time, f.items.map(feedLineWords).join("; "), f.note ?? ""]) },
    { key: "care", label: "How to look after it", columns: ["About", "What to know"], rows: care },
    { key: "jobs", label: "What gets done", columns: ["What", "When", "Note"], rows: jobs.map((j) => [j.label, dots(j.days, j.time, j.minutes && `${j.minutes} minutes`), j.note ?? ""]) },
  ];
}
