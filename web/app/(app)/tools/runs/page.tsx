import type { Metadata } from "next";
import Link from "next/link";
import { deleteRunAction } from "@/app/(app)/tools/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { BackLink } from "@/components/tools/back-link";
import { DivisionCalc, ManualRunForm } from "@/components/tools/run-forms";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listRuns } from "@/lib/data/tools";
import { formatMs, groupRuns, patternLabel, runStats, splitLabel, type Run } from "@/lib/tools/runs";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Run log and analysis" };

function Trend({ runs }: { runs: Run[] }) {
  if (runs.length < 2) return null;
  const max = Math.max(...runs.map((r) => r.ms));
  const min = Math.min(...runs.map((r) => r.ms));
  const span = Math.max(1, max - min);
  const w = 300, h = 80, gap = 4;
  const bw = (w - gap * (runs.length - 1)) / runs.length;
  return (
    <figure className="grid gap-1">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full max-w-[420px]" role="img"
        aria-label={`Last ${runs.length} runs, oldest first: ${runs.map((r) => formatMs(r.ms, 2)).join(", ")} seconds. Shorter bars are faster.`}>
        {runs.map((r, i) => {
          const bh = 16 + ((r.ms - min) / span) * (h - 20);
          return <rect key={r.id} x={i * (bw + gap)} y={h - bh} width={bw} height={bh} rx={3} fill={r.ms === min ? "#095751" : "#C9BFA8"} />;
        })}
      </svg>
      <figcaption className="text-[14px] text-muted">Last {runs.length} runs, oldest on the left. Shorter is faster; the fastest is teal.</figcaption>
    </figure>
  );
}

export default async function RunsPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const { horse } = await searchParams;
  const [runs, horses, tz] = await Promise.all([listRuns(), listHorses(), getTz()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const today = todayIn(tz);
  const shown = horse ? runs.rows.filter((r) => (horse === "none" ? !r.horseId : r.horseId === horse)) : runs.rows;
  const groups = [...groupRuns(shown).entries()].map(([k, rs]) => ({ k, rs, st: runStats(rs)! })).sort((a, b) => b.rs.length - a.rs.length);
  const best = shown.length ? Math.min(...shown.map((r) => r.ms)) : null;
  const horseOptions = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const usedHorses = [...new Set(runs.rows.map((r) => r.horseId ?? "none"))];

  return (
    <>
      <BackLink />
      <PageHeader title="Run log and analysis" sub="Every timed run, your personal bests, whether you're getting faster, and where the time goes."
        action={<ButtonLink href="/tools/timer" variant="primary" icon="clock">Time a run</ButtonLink>} />
      {runs.failed && runs.rows.length === 0 ? (
        <ErrorState title="Your runs didn't load." body="It may be a weak signal. Reload the page to try again." />
      ) : (
        <div className="grid gap-6">
          {usedHorses.length > 1 && (
            <nav aria-label="Show runs for" className="flex flex-wrap gap-2">
              {[{ id: "", name: "All horses" }, ...usedHorses.map((h) => ({ id: h, name: h === "none" ? "No horse" : names.get(h) ?? "A horse not on your list" }))].map((h) => (
                <Link key={h.id || "all"} href={h.id ? `/tools/runs?horse=${h.id}` : "/tools/runs"} aria-current={(horse ?? "") === h.id ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-medium no-underline ${(horse ?? "") === h.id ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>{h.name}</Link>
              ))}
            </nav>
          )}

          {shown.length === 0 ? (
            <EmptyState icon="clock" title="No runs yet" body="Time a run with the stopwatch, or type in a time from a show below. Your best times and trends show up here." action={{ label: "Time a run", href: "/tools/timer" }} />
          ) : (
            <section aria-labelledby="analysis" className="grid gap-3">
              <h2 id="analysis">Analysis</h2>
              <ul className="grid gap-3 lg:grid-cols-2">
                {groups.map(({ k, rs, st }) => {
                  const [hid, pat] = k.split("::");
                  const title = `${hid === "none" ? "No horse" : names.get(hid) ?? "Horse"} · ${patternLabel(pat === "none" ? null : pat)}`;
                  return (
                    <li key={k}>
                      <Card className="grid h-full gap-3" data-testid="run-group">
                        <h3 className="text-[18px]">{title}</h3>
                        <dl className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-[12px] bg-side p-2"><dt className="text-[13px] text-muted">Personal best</dt><dd className="num text-[20px] font-bold">{formatMs(st.best.ms, 2)}</dd></div>
                          <div className="rounded-[12px] bg-side p-2"><dt className="text-[13px] text-muted">Average</dt><dd className="num text-[20px] font-bold">{formatMs(st.average, 2)}</dd></div>
                          <div className="rounded-[12px] bg-side p-2"><dt className="text-[13px] text-muted">Runs</dt><dd className="num text-[20px] font-bold">{st.count}</dd></div>
                        </dl>
                        <p>{st.trendWords} Best was {longDate(st.best.date)}.</p>
                        <Trend runs={st.last10} />
                        {st.bestSplits && (
                          <div>
                            <h4 className="mb-1 font-semibold">Best splits (your &ldquo;perfect run&rdquo;: {formatMs(st.bestSplits.reduce((a, b) => a + b, 0), 2)} s)</h4>
                            <ul className="grid gap-0.5 text-[15px]">
                              {st.bestSplits.map((b, i) => (
                                <li key={i} className="num flex justify-between gap-2"><span>{splitLabel(pat, i)}</span><span>{formatMs(b, 2)} s</span></li>
                              ))}
                            </ul>
                            {st.slowestSplit && st.slowestSplit.avgLossMs > 0 && (
                              <p className="mt-2 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">
                                <span className="font-semibold">Most time lost: {splitLabel(pat, st.slowestSplit.index)}.</span> On average you&rsquo;re {formatMs(st.slowestSplit.avgLossMs, 2)} s slower there than your best. That&rsquo;s the part to practise.
                              </p>
                            )}
                          </div>
                        )}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {shown.length > 0 && (
            <section aria-labelledby="all-runs" className="grid gap-2">
              <h2 id="all-runs">All runs</h2>
              <ul className="grid gap-2" data-testid="run-list">
                {shown.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                    <span className="grid min-w-0 gap-0.5">
                      <span className="num text-[18px] font-bold">{formatMs(r.ms, 2)} s{r.ms === best && <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 text-[13px] font-semibold text-gold-ink">Best</span>}</span>
                      <span className="text-[15px] text-muted">{[longDate(r.date), r.horseId ? names.get(r.horseId) : null, patternLabel(r.pattern), r.eventName, r.source === "timer" ? "timed here" : r.source === "video" ? "timed from video" : "typed in"].filter(Boolean).join(" · ")}</span>
                      {r.splits && r.splits.length > 1 && <span className="num text-[14px] text-muted">Splits: {r.splits.map((s) => formatMs(s, 2)).join(" · ")}</span>}
                    </span>
                    <form action={deleteRunAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmButton label="Delete" confirmLabel="Tap again to delete" className="min-h-11 rounded-[12px] border-[1.5px] border-line bg-card px-3 text-[15px] font-semibold text-error hover:bg-error-soft" />
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="add-run"><Card className="grid gap-3"><h2 id="add-run">Add a run from a show</h2><ManualRunForm horses={horseOptions} today={today} /></Card></section>
            <section aria-labelledby="dcalc"><Card className="grid gap-3"><h2 id="dcalc">Which D? Division calculator</h2><DivisionCalc myBestMs={best} /></Card></section>
          </div>
        </div>
      )}
    </>
  );
}
