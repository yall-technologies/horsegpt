import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { FILTER_KEYS, type FilterKey, type TimelineFilter, type TimelineLine } from "../domain/timeline";
import { statusWord } from "../domain/live-board";
import { buttonClass } from "@core/ui/button";
import { day, usd } from "./format";

// The My Results timeline (RS-49): newest first, mine and followed together, with filters that are a plain GET form
// so they work without scripts and the link can be shared.
const LABEL: Record<FilterKey, string> = { discipline: "Discipline", level: "Level", association: "Association", status: "Status" };

export function TimelineList({ lines, choices, filter }: { lines: TimelineLine[]; choices: Record<FilterKey, string[]>; filter: TimelineFilter }) {
  return (
    <section aria-label="My Results timeline" className="grid gap-3">
      <h2 className="text-[19px]">My Results timeline</h2>
      <form method="get" className="flex flex-wrap items-end gap-2">
        {FILTER_KEYS.map((k) => (
          <label key={k} className="field">{LABEL[k]}
            <select name={k} defaultValue={filter[k] ?? ""} className="input">
              <option value="">All</option>
              {choices[k].map((v) => <option key={v} value={v}>{k === "status" ? statusWord(v) : v}</option>)}
            </select>
          </label>
        ))}
        <button type="submit" className={buttonClass("secondary", "md")}>Filter</button>
      </form>
      {!lines.length ? <EmptyState icon="ribbon" title="Nothing here yet" body="Your runs and the placings of horses and riders you follow show here, newest first." /> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card px-4">
          {lines.map((l) => (
            <li key={l.key} className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 py-2">
              <span className="w-28 text-muted">{day(l.at)}</span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{[l.horse, l.rider].filter(Boolean).join(" · ") || "Run"}</span>
                <span className="block text-[14.5px] text-muted">{[l.event, l.className, l.level].filter(Boolean).join(" · ")}</span>
              </span>
              {l.place != null ? <span className="num font-semibold">Place {l.place}</span> : null}
              {l.timeText ? <span className="num">{l.timeText}</span> : null}
              {l.moneyCents > 0 ? <span className="num">{usd(l.moneyCents / 100)}</span> : null}
              <Badge tone={l.why === "mine" ? "teal" : "neutral"}>{l.why === "mine" ? "Mine" : `Following ${l.whyLabel ?? ""}`.trim()}</Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
