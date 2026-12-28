import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { filmedRuns } from "@/lib/data/video-log";
import { listRuns } from "../../data/runs";
import { groupRuns, patternLabel, runStats } from "../../domain/runs";
import { loadToolsRules } from "../../services/load-tools-rules";
import { BackLink } from "../back-link";
import { RunGroup } from "../run-analysis";
import { DivisionCalc, RunForm } from "../run-forms";
import { RunList } from "../run-list";

export const runsMetadata: Metadata = { title: "Run log and analysis" };

export async function RunsPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const { horse } = await searchParams;
  const { runsMax } = await loadToolsRules();
  // One more than we show, to know whether there are older ones.
  const [runs, horses, tz] = await Promise.all([listRuns(runsMax + 1), listHorses(), getTz()]);
  const all = runs.rows.slice(0, runsMax);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const shown = horse ? all.filter((r) => (horse === "none" ? !r.horseId : r.horseId === horse)) : all;
  const groups = [...groupRuns(shown).entries()].sort((a, b) => b[1].length - a[1].length);
  const best = shown.length ? Math.min(...shown.map((r) => r.ms)) : null;
  const filmed = await filmedRuns(shown.filter((r) => r.source === "video").map((r) => r.id));
  const horseOptions = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const used = [...new Set(all.map((r) => r.horseId ?? "none"))];
  const filters = [{ id: "", name: "All horses" }, ...used.map((h) => ({ id: h, name: h === "none" ? "No horse" : names.get(h) ?? "A horse not on your list" }))];

  return (
    <>
      <BackLink />
      <PageHeader title="Run log and analysis" sub="Every timed run, your personal bests, whether you're getting faster, and where the time goes."
        action={<ButtonLink href="/tools/timer" variant="primary" icon="clock">Time a run</ButtonLink>} />
      {runs.failed && all.length === 0 ? (
        <ErrorState title="Your runs didn't load." body="It may be a weak signal. Reload the page to try again." />
      ) : (
        <div className="grid gap-6">
          {runs.failed && <ErrorState title="Some runs didn't load." body="It may be a weak signal. Reload the page to try again." />}
          {runs.rows.length > runsMax && <p role="note" className="notice">Only your newest runs are shown here. Older runs are still saved, but they aren&rsquo;t counted in these numbers.</p>}
          {used.length > 1 && (
            <nav aria-label="Show runs for" className="flex flex-wrap gap-2">
              {filters.map((h) => (
                <Link key={h.id || "all"} href={h.id ? `/tools/runs?horse=${h.id}` : "/tools/runs"} aria-current={(horse ?? "") === h.id ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-medium no-underline ${(horse ?? "") === h.id ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>{h.name}</Link>
              ))}
            </nav>
          )}

          {shown.length === 0 ? (
            <EmptyState icon="clock" title="No runs yet" body="Time a run with the stopwatch, or type in a time from a show below. Your best times and trends show up here." action={{ label: "Time a run", href: "/tools/timer" }} />
          ) : (
            <>
              <section aria-labelledby="analysis" className="grid gap-3">
                <h2 id="analysis">Analysis</h2>
                <ul className="grid gap-3 lg:grid-cols-2">
                  {groups.map(([key, rs]) => {
                    const [hid = "", pat] = key.split("::");
                    const stats = runStats(rs);
                    const title = `${hid === "none" ? "No horse" : names.get(hid) ?? "Horse"} · ${patternLabel(pat === "none" ? null : pat)}`;
                    return stats && <li key={key} className="min-w-0"><RunGroup title={title} pattern={pat} stats={stats} /></li>;
                  })}
                </ul>
              </section>
              <section aria-labelledby="all-runs" className="grid gap-2">
                <h2 id="all-runs">All runs</h2>
                <RunList runs={shown} names={names} best={best} filmed={filmed} />
              </section>
            </>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="add-run"><Card className="grid gap-3"><h2 id="add-run">Add a run from a show</h2><RunForm horses={horseOptions} today={todayIn(tz)} /></Card></section>
            <section aria-labelledby="dcalc"><Card className="grid gap-3"><h2 id="dcalc">Which D? Division calculator</h2><DivisionCalc myBestMs={best} /></Card></section>
          </div>
        </div>
      )}
    </>
  );
}
