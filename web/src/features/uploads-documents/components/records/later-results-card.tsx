import type { HorseRecordData, ResultRow } from "../../domain/extract-core";
import { dollars, ordinal, shortDate } from "../../domain/extract-core";
import { RecordQuestion } from "./record-question";
import { SectionCard } from "./section-card";

// Results we already hold from after the report, each with its source.
export function LaterResultsCard({ record, recordId }: { record: HorseRecordData; recordId?: string }) {
  const rows = record.laterResults;
  if (!rows.length && !record.question) return null;
  const groups = new Map<string, ResultRow[]>();
  for (const r of rows) groups.set(`${r.event}|${r.date}`, [...(groups.get(`${r.event}|${r.date}`) ?? []), r]);
  return (
    <SectionCard title="Since the report" sources={rows[0] ? [rows[0].source] : undefined} id="later">
      <ul className="divide-y divide-line">
        {[...groups.values()].map((g) => {
          const r = g[0];
          if (!r) return null;
          const won = g.reduce((t, x) => t + (x.money ?? 0), 0);
          const paid = g.filter((x) => x.place != null);
          return (
            <li key={r.id} className="flex gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1">
                <p><strong>{r.event}</strong> <span className="text-muted">· {[r.city, shortDate(r.date), r.producer].filter(Boolean).join(" · ")}</span></p>
                <p className="text-[15px] text-muted">
                  {paid.length ? paid.map((x) => `${x.className ?? "Class"} ${ordinal(x.place!)}`).join(" · ") : `${g.length} ${g.length === 1 ? "entry" : "entries"}, no checks listed`}
                  {r.rider && ` · ${r.rider}`}
                </p>
              </div>
              {won > 0 && <span className="shrink-0 font-bold num">{dollars(won)}</span>}
            </li>
          );
        })}
      </ul>
      {record.question && <RecordQuestion recordId={recordId} id={record.question.id} text={record.question.text} />}
    </SectionCard>
  );
}
