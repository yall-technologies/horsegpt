import Link from "next/link";
import { shortDate, timeIn, ymdIn } from "@/lib/care-dates";
import { quietWords, sinceWords } from "../domain/watch-words";
import type { Watch } from "../services/load-watches";

const BOX = "grid min-h-12 gap-1 rounded-[16px] border-error bg-error-soft px-4 py-3 text-ink no-underline";

/** Open alarms and quiet alarm devices, at the very top of the foal watch list. */
export function WatchNotices({ watches, now, tz, today }: { watches: Watch[]; now: Date; tz: string; today: string }) {
  const ringing = watches.filter((w) => w.alarm_at);
  const quiet = watches.filter((w) => w.device_quiet && w.device_heard);
  if (!ringing.length && !quiet.length) return null;
  const when = (at: string) => { const d = ymdIn(at, tz); return d === today ? timeIn(at, tz) : `${timeIn(at, tz)} on ${shortDate(d, today)}`; };
  return (
    <section aria-labelledby="now-h" className="grid gap-3">
      <h2 id="now-h" className="sr-only">Needs you now</h2>
      {ringing.map((w) => (
        <Link key={w.breeding_id} href={`/breeding/watch/${w.breeding_id}`} className={`${BOX} border-4`}>
          <span className="text-[24px] font-bold text-error long-text">FOALING NOW: {w.mare_name ?? "your mare"}</span>
          <span className="num long-text">Raised {sinceWords(w.alarm_at!, now)}. {w.taken_by ? `${w.taken_by} is on it.` : "Nobody has said they're on it."} Open her alarm.</span>
        </Link>
      ))}
      {quiet.map((w) => (
        <Link key={w.breeding_id} href={`/breeding/watch/${w.breeding_id}`} className={`${BOX} border-2`}>
          <span className="font-bold long-text">{quietWords(when(w.device_heard!), w.mare_name ?? undefined)}</span>
        </Link>
      ))}
    </section>
  );
}
