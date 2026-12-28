import { Card } from "@core/ui/card";
import { Field, TextInput } from "@/components/care/fields";
import { longDate } from "@/lib/care-dates";
import { jobUseAction } from "../actions/job-use";
import { TEXT, WIDE } from "../config/limits";
import type { Use } from "../domain/types";
import { byTag } from "../domain/words";
import { StockForm } from "./stock-form";

/** Runs logged at this job, one line for each day, number of runs and what it was. */
function lines(use: Use[], tags: Map<string, string>) {
  const by = new Map<string, { key: string; day: string; runs: number; what: string | null; tags: { tag: string }[] }>();
  for (const u of use) {
    const key = `${u.used_on}|${u.runs}|${u.what ?? ""}`;
    const line = by.get(key) ?? { key, day: u.used_on, runs: u.runs, what: u.what, tags: [] };
    line.tags.push({ tag: tags.get(u.stock_id) ?? "not listed" });
    by.set(key, line);
  }
  return [...by.values()];
}

// Log runs for everyone who went, and read what was logged.
export function JobRuns({ jobId, today, ids, use, tags }: { jobId: string; today: string; ids: string[]; use: Use[]; tags: Map<string, string> }) {
  return (
    <Card className="grid gap-4">
      {ids.length > 0 && (
        <StockForm action={jobUseAction} submit={`Log runs for ${ids.length} head`} icon="plus" variant="secondary" hidden={{ job: jobId, ids: ids.join(",") }}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Day" htmlFor="job-day"><TextInput id="job-day" name="day" type="date" required defaultValue={today} max={today} /></Field>
            <Field label="Runs each" htmlFor="job-runs"><TextInput id="job-runs" name="runs" type="number" inputMode="numeric" min={1} max={WIDE.runs} required defaultValue={1} /></Field>
            <Field label="What (optional)" htmlFor="job-what"><TextInput id="job-what" name="what" maxLength={TEXT.name} autoComplete="off" /></Field>
          </div>
        </StockForm>
      )}
      {use.length === 0 ? <p className="text-muted">No runs are logged at this job.</p> : (
        <ul className="grid gap-2">
          {lines(use, tags).map((l) => (
            <li key={l.key} className="long-text">
              <span className="font-semibold">{[longDate(l.day), `${l.runs} ${l.runs === 1 ? "run" : "runs"} each`, l.what].filter(Boolean).join(" · ")}</span>
              <span className="block text-[14.5px] text-muted">{`Tags: ${l.tags.sort(byTag).map((t) => t.tag).join(", ")}`}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
