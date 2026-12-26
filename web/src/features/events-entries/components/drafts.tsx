import Link from "next/link";
import type { DraftEvent } from "@/lib/data/events";
import { dateRange } from "@/lib/events-core";
import { Icon } from "@core/ui/icons";

export function Drafts({ rows }: { rows: DraftEvent[] }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby="drafts-h" className="grid gap-2">
      <h2 id="drafts-h">Your drafts from flyers</h2>
      <p className="text-[15px] text-muted">Only you can see these.</p>
      <ul className="grid gap-2">
        {rows.map((d) => (
          <li key={d.id}><Link href={`/events/drafts/${d.id}`} className="flex min-h-12 items-center gap-2 rounded-[12px] border border-line bg-card px-4 py-2 font-semibold no-underline hover:bg-soft">
            <Icon name="pencil" className="text-teal" />{d.name}<span className="ml-auto text-[14.5px] font-normal text-muted">{dateRange(d.starts_on, null)}</span></Link></li>
        ))}
      </ul>
    </section>
  );
}
