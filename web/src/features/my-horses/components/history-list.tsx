import { EmptyState } from "@core/ui";
import { fmtDay } from "@/lib/care-dates";
import type { HistoryLine } from "../services/load-history";

export function HistoryList({ lines }: { lines: HistoryLine[] }) {
  if (!lines.length) return <EmptyState icon="clock" title="No changes yet" body="When someone changes this horse's name, breed, status or other details, the old and new value show here." />;
  return (
    <ol className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="horse-history">
      {lines.map((c) => (
        <li key={c.id} className="grid gap-0.5 px-4 py-3">
          <p className="font-semibold">{c.what}</p>
          {(c.from || c.to) && (
            <p className="long-text">{c.from ? <><span className="text-muted">Was </span>{c.from}<span className="text-muted">, now </span></> : <span className="text-muted">Set to </span>}{c.to ?? "empty"}</p>
          )}
          <p className="text-[15px] text-muted">{[fmtDay(c.at.slice(0, "2000-01-01".length)), c.who ? `by ${c.who}` : null, c.how].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ol>
  );
}
