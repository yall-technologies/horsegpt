import { Badge, EmptyState } from "@core/ui";
import { whenWords } from "@core/admin/when";
import { runWords } from "../domain/run-words";
import type { ImportRun } from "../server/read-scrapers";

/** The latest runs, newest first. Failed ones are marked in words and color. */
export function RunHistory({ runs, failed }: { runs: ImportRun[]; failed: boolean }) {
  return (
    <section aria-labelledby="run-history" className="mt-6 grid gap-2">
      <h2 id="run-history" className="text-[19px]">Run history</h2>
      {failed ? <p role="alert" className="error-box">Run history couldn&rsquo;t load.</p>
        : runs.length === 0 ? <EmptyState icon="clock" title="No runs yet" body="Each run shows here after it happens." />
          : (
            <ul className="grid gap-2">
              {runs.map((r) => (
                <li key={r.id} className="grid gap-1 rounded-[12px] border border-line p-3">
                  <span className="break-all">{r.source_url ?? "No page address"}</span>
                  <span className="flex flex-wrap items-center gap-2 text-muted">
                    {whenWords(r.fetched_at)}
                    <Badge tone={r.status === "failed" ? "danger" : "neutral"}>{runWords(r.exit_gate, r.status)}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
    </section>
  );
}
