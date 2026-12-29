import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { classById, classResults, eventEntries, eventForOffice } from "@/lib/data/producer";
import { liveNumbers } from "@core/policy/live";
import { PageHeader } from "@core/ui/page-header";
import { ErrorState } from "@core/ui/error-state";
import { EmptyState } from "@core/ui/empty-state";
import { judgeSheet } from "../data/day-scorer";
import type { ScoreRun } from "../domain/day-run";
import { DayScorer } from "./day-scorer";

export const scorerMetadata: Metadata = { title: "Scorer" };

export async function ScorerPage({ params }: { params: Promise<{ id: string; classId: string }> }) {
  const { id, classId } = await params;
  const a = await eventForOffice(id);
  if (a === "error") return <ErrorState title="The scorer can't load right now" body="Runs you saved are safe. Try again in a minute." />;
  if (!a) notFound();
  const k = await classById(classId);
  if (!k || k.event_id !== id) notFound();
  if (!a.canRun) return <ErrorState title="Only the office and scorers can enter runs" body="Ask the event's owner to add you as a scorer." />;
  const [entries, results, sheet, numbers] = await Promise.all([eventEntries(id, classId), classResults(classId), judgeSheet(classId), liveNumbers(["producer_penalty_seconds"])]);
  if (entries.state === "error" || results.state === "error" || sheet.failed) return <ErrorState title="Runs can't be read right now" body="Try again in a minute." />;
  const runs: ScoreRun[] = entries.rows
    .filter((e) => e.draw_position != null && !["scratched", "cancelled"].includes(e.status))
    .sort((x, y) => (x.draw_position ?? 0) - (y.draw_position ?? 0))
    .map((e) => {
      const r = results.rows.find((x) => x.entry_id === e.id);
      return {
        entryId: e.id, draw: e.draw_position!, back: e.back_number, rider: e.rider_name ?? "Rider", horse: e.horse_name ?? "Horse", dragBefore: e.drag_before,
        saved: r ? { time: r.time_seconds != null ? Number(r.time_seconds) : null, code: r.no_time_code, score: r.score != null ? Number(r.score) : null } : null,
        judgeScores: sheet.scores.get(e.id) ?? {},
      };
    });
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <p><Link href={`/producer/events/${id}?tab=scoring`} className="underline">Back to {a.event.name}</Link></p>
      <PageHeader title={`Score: ${k.name}`} sub={`${runs.filter((r) => r.saved).length} of ${runs.length} runs saved. Runs save on this phone first and send when there's signal.`} />
      {!runs.length ? <EmptyState icon="flag" title="Nothing drawn yet" body="Draw the class first; runs show here in the order of go." action={{ label: "Go to the draw", href: `/producer/events/${id}?tab=draw` }} />
        : <DayScorer eventId={id} classId={classId} runs={runs} judges={sheet.judges} penalty={numbers.producer_penalty_seconds} />}
      {runs.length > 0 && <p><Link href={`/producer/events/${id}?tab=scoring`} className="underline">When every run is in, finalize placings and payouts</Link>.</p>}
    </div>
  );
}
