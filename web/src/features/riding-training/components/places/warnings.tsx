import { Icon } from "@core/ui/icons";
import { longDate } from "@/lib/care-dates";
import type { TrailReport } from "../../data/trail-reports";

/** Warning reports near a route: an icon and words, never color alone. */
export function Warnings({ reports, label }: { reports: TrailReport[]; label: (key: string) => string }) {
  if (!reports.length) return null;
  return (
    <div role="note" aria-label="Trail warnings" className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4">
      <p className="flex items-center gap-2 font-semibold"><Icon name="alert" />Trail warning</p>
      <ul className="grid gap-1">
        {reports.map((r) => <li key={r.id} className="long-text">{r.place}: {r.words.map(label).join(", ")}, seen {longDate(r.seen_on)}</li>)}
      </ul>
    </div>
  );
}
