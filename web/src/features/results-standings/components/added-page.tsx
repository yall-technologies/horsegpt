import { ResultsTabs } from "@/components/results/results-tabs";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { addedRuns, type AddedRun } from "../data/added-runs";
import { resultNumbers } from "../data/numbers";
import { AddedRunRow, type Part } from "./added-run";

const TITLE: Record<Part, string> = { waiting: "Waiting for your show to check", mine: "Runs I added", others: "Runs other members added" };

/** Runs riders added themselves: who sees them, and who says they are right. */
export async function AddedPage() {
  const [n, open] = await Promise.all([resultNumbers(["results_rows_shown", "results_confirms_needed"]), readLiveFlag("results_member_checks")]);
  const runs = n && (await addedRuns(n.results_rows_shown));
  const part = (p: Part, rows: AddedRun[]) => rows.length > 0 && (
    <section key={p} aria-labelledby={`added-${p}`} className="grid gap-2">
      <h2 id={`added-${p}`}>{TITLE[p]}</h2>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid={`added-${p}`}>{rows.map((r) => <AddedRunRow key={r.id} r={r} part={p} needed={n?.results_confirms_needed ?? null} open={open} />)}</ul>
    </section>
  );
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Runs added by riders" sub="A run you add is yours alone until you share it. Other members and the show can then confirm it."><div className="mt-3"><ButtonLink href="/add-results" icon="plus" size="sm">Add a run</ButtonLink></div></PageHeader>
      <ResultsTabs current="added" />
      {!runs ? <ErrorState title="These runs didn't load" body="Try again in a minute." />
        : !runs.mine.length && !runs.others.length && !runs.waiting.length ? <EmptyState icon="ribbon" title="Nobody has added a run yet" body="Ran somewhere we don't have? Add it with a sheet, a photo or by typing." action={{ label: "Add a run", href: "/add-results" }} />
        : <>{part("waiting", runs.waiting)}{part("mine", runs.mine)}{part("others", runs.others)}</>}
    </div>
  );
}
