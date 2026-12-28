import Link from "next/link";
import { Fragment } from "react";
import { fmtDay } from "@/lib/care-dates";
import { horsePage } from "@/lib/horse-ref";
import type { WeekHorse, WeekItem } from "../domain/week";

const DAY = "2000-01-01".length;

// Fixed words and the member's own words sit in separate pieces, so Spanish can swap the fixed ones.
function Rows({ title, items }: { title: string; items: WeekItem[] }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-1">
      <h3 className="px-4 text-[15px] text-muted">{title}</h3>
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.id}><Link href={i.href} className={`block min-h-12 px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink ${i.urgent ? "bg-error-soft" : ""}`}>
            {i.parts.map((p, n) => <Fragment key={n}>{n > 0 && " "}<span className="long-text">{p}</span></Fragment>)}
            <span className="block text-[15px] text-muted tabular-nums">{fmtDay(i.at.slice(0, DAY))}</span></Link></li>
        ))}
      </ul>
    </div>
  );
}

export function WeekList({ horses }: { horses: WeekHorse[] }) {
  return (
    <>
      {horses.map((h) => (
        <section key={h.id} aria-labelledby={`week-${h.id}`} className="grid gap-2 rounded-[16px] border border-line bg-card py-3" data-testid="week-horse">
          <h2 id={`week-${h.id}`} className="px-4 text-[20px]"><Link href={horsePage(h.id)} className="inline-flex min-h-12 items-center long-text" data-no-translate>{h.name}</Link></h2>
          <Rows title="What happened" items={h.happened} />
          <Rows title="Coming up" items={h.coming} />
        </section>
      ))}
    </>
  );
}
