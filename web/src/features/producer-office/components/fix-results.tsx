import type { ResultRow } from "@/lib/data/producer";
import { fmtTime } from "@/lib/producer-core";
import { cardClass, summaryClass } from "./section";
import { CorrectResult } from "./sheet-correct-result";

/** Every saved run of a class with its own fix form: a name, a time, a no-time, a place or the money. */
export function FixResults({ eventId, rows, name }: { eventId: string; rows: ResultRow[]; name: string }) {
  return (
    <details>
      <summary className={summaryClass}>Fix a result<span className="sr-only">: {name}</span></summary>
      <ul className="grid gap-2">
        {rows.map((r) => {
          const time = r.time_seconds != null ? fmtTime(r.time_seconds) : r.time_text;
          return (
            <li key={r.id} className={cardClass}>
              <p className="num"><strong>{r.place ?? "No place"}</strong> · {r.rider_name ?? "Rider"} · {r.horse_name ?? "Horse"} · {r.no_time_code ?? time ?? ""}</p>
              <CorrectResult resultId={r.id} eventId={eventId} rider={r.rider_name} horse={r.horse_name} time={time} place={r.place} moneyCents={r.money_cents} noTimeCode={r.no_time_code} />
            </li>
          );
        })}
      </ul>
    </details>
  );
}
