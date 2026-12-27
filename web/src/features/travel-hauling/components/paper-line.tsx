import { Badge, Icon } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import type { Paper, Trip } from "@/lib/data/travel";
import { judgeInOutbreak, type Need } from "../domain/outbreak";

type Bad = Exclude<ReturnType<typeof judgeInOutbreak>, "ok">;
const JUDGED: Record<Bad, { tone: "danger" | "warn"; words: (d: string, n: number) => string }> = {
  missing: { tone: "warn", words: () => "Not on file" },
  old: { tone: "danger", words: (d, n) => `Dated ${d}, older than ${n} days` },
  runs_out: { tone: "warn", words: (d, n) => `Dated ${d}, passes ${n} days before you're home` },
  after_leaving: { tone: "danger", words: (d) => `Dated ${d}, after the day you leave` },
  call_first: { tone: "warn", words: (d) => `Dated ${d}. Outbreak rules apply, so call first` },
};

/** One horse's paper against the strictest rule on the trip. A green tick only when nothing else could turn it away. */
export function PaperLine({ label, paper, need, trip, outbreak }: { label: string; paper?: Paper; need: Need; trip: Trip; outbreak: boolean }) {
  if (!need) return null;
  const judge = judgeInOutbreak(paper?.date, trip.leaveOn, trip.returnOn, need.days, outbreak);
  const bad = judge === "ok" ? null : JUDGED[judge], day = paper ? longDate(paper.date) : "";
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{label}</span>
      {bad ? <Badge tone={bad.tone}><Icon name="alert" size={14} />{bad.words(day, need.days)}</Badge>
        : <Badge tone="ok"><Icon name="check" size={14} />Dated {day}{!need.allKnown && `, inside the usual ${need.days} days`}</Badge>}
    </li>
  );
}
