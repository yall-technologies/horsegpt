import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import type { RideRecord } from "../../domain/records";

/** Records as links to the ride that set each one. */
export function RecordList({ records, label }: { records: RideRecord[]; label: string }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={label}>
      {records.map((r) => (
        <li key={r.key}>
          <Link href={`/ride/${r.logId}`} className="grid h-full content-start gap-0.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="text-[14px] font-semibold text-muted">{r.title}</span>
            <span className="num text-[22px] font-bold long-text">{r.words}</span>
            <span className="text-[14px] text-muted">{r.key === "week" ? `Week of ${longDate(r.monday ?? r.on)}` : longDate(r.on)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
