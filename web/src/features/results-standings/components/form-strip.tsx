import Link from "next/link";
import { day, eventHref, timeOrScore, usd } from "@/components/results/format";
import { placeLabel } from "@/lib/data/results-read";
import { lastRuns } from "../domain/form";
import type { RecordLine } from "../domain/lines";

/** The latest runs side by side, newest first. */
export function FormStrip({ lines, most }: { lines: RecordLine[]; most: number }) {
  const runs = lastRuns(lines, most);
  if (!runs.length) return null;
  return (
    <section aria-labelledby="form-h" className="grid gap-2">
      <h2 id="form-h">Recent form</h2>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" data-testid="form-strip">
        {runs.map(({ line: l, place, money }, i) => {
          const body = (
            <>
              <span className="block text-[20px] font-bold leading-tight num">{placeLabel(place != null ? String(place) : l.place)}</span>
              <span className="block text-[14.5px] num">{timeOrScore(l.time_sec, l.score) ?? "No time or score"}</span>
              <span className="block text-[14.5px] text-muted">{day(l.event_date)}</span>
              {money > 0 && <span className="block text-[14.5px] font-semibold num">{usd(money)}</span>}
              <span className="sr-only">{l.event_name}</span>
            </>
          );
          const box = "block h-full min-h-12 rounded-[12px] border border-line bg-card px-3.5 py-2.5 text-ink no-underline";
          return <li key={i}>{l.event_src && l.event_ref ? <Link href={eventHref(l.event_src, l.event_ref)} className={`${box} hover:bg-side`}>{body}</Link> : <span className={box}>{body}</span>}</li>;
        })}
      </ol>
    </section>
  );
}
