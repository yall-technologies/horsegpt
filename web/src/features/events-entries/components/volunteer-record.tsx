import Link from "next/link";
import { clock, when } from "@/lib/events-core";
import type { MyShift } from "../data/my-entries";
import { hoursDone } from "../domain/hours";

/** Shifts a member has taken, with hours: enough to show a school, a club or a 4-H leader. */
export function VolunteerRecord({ shifts, tz, thanks, now }: { shifts: MyShift[]; tz: string; thanks: string; now: Date }) {
  if (!shifts.length) return null;
  return (
    <section aria-labelledby="vol-h" className="grid gap-3">
      <h2 id="vol-h">Volunteer record</h2>
      <p><strong className="num" data-testid="volunteer-hours">{hoursDone(shifts, now)}</strong> hours done. {thanks}</p>
      <ul className="grid gap-1">
        {shifts.map((s) => <li key={s.id} className="flex flex-wrap gap-x-3 rounded-[12px] bg-side px-3 py-2"><span className="font-semibold">{s.role}</span>
          {s.events && <Link href={`/events/${s.events.slug}#volunteer`} className="text-teal-dark underline underline-offset-4">{s.events.name}</Link>}
          <span className="text-muted num">{when(s.starts_at, s.events?.timezone ?? tz)} to {clock(s.ends_at, s.events?.timezone ?? tz)}</span></li>)}
      </ul>
    </section>
  );
}
