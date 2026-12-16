import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ScoreBox } from "@/components/community/game-forms";
import { BackLink, LoadFailed, NotOnYet } from "@/components/community/view";
import { compare } from "@/lib/fan-judging";
import { ordinal } from "@/lib/fantasy";
import { gameEvent, judgeClasses, judgeRuns } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Fan judging" };

// Score each run as it goes; once the official results are in, scores lock and you see how you compare.
export default async function JudgePage({ params }: { params: Promise<{ eventId: string; classId: string }> }) {
  const { eventId, classId } = await params;
  if (![eventId, classId].every((x) => /^[0-9a-f-]{36}$/i.test(x))) notFound();
  const [e, classes, runs] = await Promise.all([gameEvent(eventId), judgeClasses(eventId), judgeRuns(classId)]);
  const cls = classes.rows.find((c) => c.id === classId);
  if (!e || (classes.state === "ok" && !cls)) notFound();
  const back = <BackLink href={`/community/games/${eventId}?tab=judge`}>{e.name}</BackLink>;
  if (runs.state === "missing") return <>{back}<NotOnYet what="Games" icon="flag" /></>;
  if (runs.state === "error") return <>{back}<LoadFailed what="The runs" href={`/community/games/${eventId}/judge/${classId}`} /></>;
  const c = compare(runs.rows.map((r) => ({ entryId: r.entry_id, label: r.horse_name ?? "", mine: r.my_score, official: r.official_score, officialPlace: r.official_place })));
  const anyOfficial = runs.rows.some((r) => r.official_score != null || r.official_place != null);
  return (
    <div className="mx-auto max-w-4xl">
      {back}
      <PageHeader title={cls?.name ?? "Class"} sub={anyOfficial ? "Official results are in. Your scores are locked for runs with a result." : "Type your score for each run. It saves as you go."} />
      {anyOfficial && (
        <Card tone="cream" className="mb-5 grid gap-1.5">
          <h2 className="text-[18px]">How you did</h2>
          <p aria-live="polite">{c.verdict}</p>
          {c.compared > 0 && <p className="text-[15px] text-muted">{c.closeCalls} of {c.compared} within 1 point.{c.winnerMatch != null && (c.winnerMatch ? " You picked the winner!" : " Your top run didn't win.")}</p>}
        </Card>
      )}
      {runs.rows.length === 0 ? <EmptyState icon="flag" title="No runs yet" body="Runs show here once the draw is out." /> : (
        <ul className="grid gap-2" aria-label="Runs">
          {runs.rows.map((r) => {
            const locked = r.official_score != null || r.official_place != null || r.no_time_code != null;
            const label = `${r.horse_name ?? "Horse"}${r.rider ? ` and ${r.rider}` : ""}`;
            const myPlace = c.myPlaces.get(r.entry_id);
            const diff = r.my_score != null && r.official_score != null ? Math.round((r.my_score - r.official_score) * 100) / 100 : null;
            return (
              <li key={r.entry_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] border border-line bg-card p-3.5">
                <span className="w-9 shrink-0 text-[15px] text-muted">{r.draw != null ? `#${r.draw}` : ""}</span>
                <span className="grid min-w-0 flex-1 basis-44">
                  <span className="truncate font-semibold">{r.horse_name ?? "Horse"}</span>
                  <span className="truncate text-[14.5px] text-muted">{r.rider ?? "Rider"}</span>
                </span>
                <span className="grid gap-0.5 text-[15px]">
                  <span className="text-[13px] text-muted">You</span>
                  <ScoreBox classId={classId} entryId={r.entry_id} initial={r.my_score} locked={locked} label={label} />
                </span>
                {locked && (
                  <span className="grid min-w-36 gap-0.5 text-[15px]">
                    <span className="text-[13px] text-muted">Official</span>
                    <span className="font-semibold">{r.no_time_code ?? r.official_score ?? r.official_time ?? "–"}{r.official_place ? ` · ${ordinal(r.official_place)}` : ""}</span>
                    {diff != null && <span className="text-[13.5px] text-muted">{diff === 0 ? "Spot on" : `${diff > 0 ? "+" : ""}${diff} vs judges`}{myPlace ? ` · you had it ${ordinal(myPlace)}` : ""}</span>}
                    {r.crowd_n ? <span className="text-[13.5px] text-muted">Fans: {r.crowd_avg} ({r.crowd_n})</span> : null}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
