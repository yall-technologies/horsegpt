import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@core/ui/icons";
import { itemHref } from "../../domain/item-href";
import type { SummaryLine } from "../../domain/summary-check";

/** The AI's summary. Every sentence opens the dates it is about. */
export function SummaryCard({ lines, children }: { lines: SummaryLine[]; children?: ReactNode }) {
  return (
    <section aria-labelledby="h-summary" className="mb-6 grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 id="h-summary" className="flex items-center gap-2 text-[18px]"><Icon name="chat" size={20} className="text-teal" />Your day in short</h2>
      <ul className="grid gap-2">
        {lines.map((l) => (
          <li key={l.text} className="long-text">
            <p>{l.text}</p>
            <p className="flex flex-wrap gap-x-4 text-[15px]">
              {l.items.map((i) => <Link key={`${i.id}:${i.at}`} href={itemHref(i.id, i.at)} className="inline-flex min-h-11 items-center long-text">{i.title}</Link>)}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><p className="min-w-0 flex-1 basis-48 text-[14.5px] text-muted">Written by AI from your dates. The full list is below.</p>{children}</div>
    </section>
  );
}
