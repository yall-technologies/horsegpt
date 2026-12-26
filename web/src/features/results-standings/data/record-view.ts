import "server-only";
import { applyView, readView, viewChoices, viewQuery, type LineView, type ViewQuery } from "../domain/line-view";
import type { RecordLine } from "../domain/lines";
import { resultNumbers } from "./numbers";

export type RecordView<T extends RecordLine> = { view: LineView; choices: ReturnType<typeof viewChoices>; lines: T[]; shown: T[]; query: string; formRuns: number | null };

/** The list as the address asks for it. Without the Admin number for how many to show, every line shows. */
export async function recordView<T extends RecordLine>(lines: T[], q: ViewQuery & { all?: string }): Promise<RecordView<T>> {
  const n = await resultNumbers(["results_rows_shown", "results_form_runs"]);
  const choices = viewChoices(lines);
  const view = readView(q, choices);
  const fits = applyView(lines, view);
  return { view, choices, lines: fits, shown: q.all === "1" || !n ? fits : fits.slice(0, n.results_rows_shown), query: viewQuery(view), formRuns: n?.results_form_runs ?? null };
}
