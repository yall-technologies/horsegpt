import type { Loaded } from "@core/data/db";
import { ErrorState } from "@core/ui/error-state";
import type { PublicResult } from "../data/sheet-read";
import { CorrectResult } from "./sheet-correct-result";
import { Line, Section, cardClass } from "./section";

/** The published results from this sheet, each with its own fix form. */
export function SheetResults({ results, eventId }: { results: Loaded<PublicResult>; eventId: string | null }) {
  return (
    <Section id="results" title="Fix one result">
      {results.failed ? <ErrorState title="The results can't be read right now" body="Try again in a minute." />
        : !results.rows.length ? <Line>No results from this sheet are showing.</Line>
        : (
          <ul className="grid gap-2">
            {results.rows.map((r) => (
              <li key={r.id} className={cardClass}>
                <p className="num"><strong>{r.place ?? "No place"}</strong> · {r.rider_name ?? "Rider"} · {r.horse_name ?? "Horse"} · {r.time_text ?? r.no_time_code ?? ""}{r.status === "corrected" ? " · Fixed" : ""}</p>
                <CorrectResult resultId={r.id} eventId={eventId} rider={r.rider_name} horse={r.horse_name} time={r.time_text} place={r.place} moneyCents={r.money_cents} noTimeCode={r.no_time_code} />
              </li>
            ))}
          </ul>
        )}
    </Section>
  );
}
