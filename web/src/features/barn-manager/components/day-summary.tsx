import { Badge, ButtonLink } from "@core/ui";
import { dayTitle } from "@/lib/care-dates";
import { dayReads } from "../data/day";
import { daySummary, type DayLine } from "../domain/day-summary";
import { Part, Quiet, Row, Rows } from "./panel";

function Lines({ lines }: { lines: readonly DayLine[] }) {
  return (
    <Rows label="What happened that day">
      {lines.map((l) => (
        <Row key={l.key} title={l.title} more={l.words} side={
          <div className="flex items-center gap-3">
            {l.tone === "warn" && <Badge tone="warn">Needs a look</Badge>}
            <ButtonLink href={l.href} size="sm" aria-label={`Open ${l.title}`} className="print:hidden">Open</ButtonLink>
          </div>
        } />
      ))}
    </Rows>
  );
}

/** One past day at the barn. `full` shows every line, for the page people print; otherwise a good day is folded away. */
export async function DaySummary({ barn, day, tz, manage, full = false }: { barn: string; day: string; tz: string; manage: boolean; full?: boolean }) {
  const lines = daySummary(await dayReads(barn, day, tz, manage));
  const bad = lines.some((l) => l.tone === "warn");
  const none = <Quiet>Nothing was set up or written down for this day.</Quiet>;
  if (full) return <Part title={dayTitle(day)}>{lines.length ? <Lines lines={lines} /> : none}</Part>;
  return (
    <Part title="Yesterday" action={<ButtonLink href={`/barn/reports?report=day&day=${day}`} size="sm">Print or pick a day</ButtonLink>}>
      {lines.length === 0 ? none : (
        <details open={bad} className="grid gap-2">
          <summary className="min-h-12 cursor-pointer py-3 font-semibold">{bad ? "Some things need a look." : "Nothing went wrong."}</summary>
          <Lines lines={lines} />
        </details>
      )}
    </Part>
  );
}
