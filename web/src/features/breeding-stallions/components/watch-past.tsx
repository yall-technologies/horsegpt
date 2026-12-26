import Link from "next/link";
import { shortDate, timeIn, ymdIn } from "@/lib/care-dates";
import { ENDED_WORDS } from "../domain/watch-words";
import type { PastAlarm, Watch } from "../services/load-watches";

/** Alarms that are over. After a foaling, points whoever runs the watch to write it down. */
export function WatchPast({ watch, past, tz, today }: { watch: Watch; past: PastAlarm[]; tz: string; today: string }) {
  const record = watch.level === 2 && !watch.foaled_on && !watch.alarm_id && past[0]?.ended_as === "foaled";
  return (
    <section aria-labelledby="past-h" className="grid gap-3">
      {record && <p><Link href={`/breeding/${watch.breeding_id}#foaling`} className="inline-flex min-h-12 items-center rounded-[12px] border-2 border-teal px-4 font-semibold">Record the foaling</Link></p>}
      <h2 id="past-h">Past alarms</h2>
      {past.length === 0 ? <p className="text-muted">No past alarms. When an alarm ends it is listed here.</p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {past.map((a) => (
            <li key={a.id} className="grid gap-1 px-4 py-3">
              <p className="font-semibold num">{shortDate(ymdIn(a.raised_at, tz), today)} at {timeIn(a.raised_at, tz)}: {a.ended_as ? ENDED_WORDS[a.ended_as] : "Over"}</p>
              <p className="text-[15px] text-muted long-text">{a.source === "device" ? "From her alarm device" : "Called by a person"}{a.note ? `. ${a.note}` : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
