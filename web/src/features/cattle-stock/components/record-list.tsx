// Lines of one kind of record: the day in bold, then what happened, then a button when there is one.
import type { ReactNode } from "react";
import { longDate } from "@/lib/care-dates";

export type RecordLine = { id: string; day: string; text: string; extra?: ReactNode; action?: ReactNode };

export function RecordList({ lines }: { lines: RecordLine[] }) {
  return (
    <ul className="grid gap-2">
      {lines.map((l) => (
        <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2">
          <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{longDate(l.day)}</span> · {l.text}{l.extra && <span className="ml-2">{l.extra}</span>}</span>
          {l.action}
        </li>
      ))}
    </ul>
  );
}
