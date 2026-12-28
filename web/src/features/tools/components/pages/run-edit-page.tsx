import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { filmedRuns } from "@/lib/data/video-log";
import { getRun } from "../../data/runs";
import { BackLink } from "../back-link";
import { RunForm } from "../run-forms";

export const runEditMetadata: Metadata = { title: "Edit a run" };

export async function RunEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ run, failed }, horses, tz] = await Promise.all([getRun(id), listHorses(), getTz()]);
  // A filmed run is changed on its own page, so its time and its video stay together.
  if (run?.source === "video" && (await filmedRuns([run.id])).has(run.id)) redirect(`/video/${run.id}`);
  return (
    <>
      <BackLink href="/tools/runs" label="Run log" />
      {failed ? <ErrorState title="That run didn't load." body="It may be a weak signal. Reload the page to try again." />
        : !run ? <EmptyState className="mt-4" icon="clock" title="That run isn't on your list" body="It may have been deleted, or it belongs to another account." action={{ label: "Go to the run log", href: "/tools/runs" }} />
        : (
          <>
            <PageHeader title="Edit a run" sub="Fix the time, the horse, the date or anything else, then save." />
            <Card className="max-w-3xl">
              <RunForm key={run.id} run={run} today={todayIn(tz)} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} />
            </Card>
          </>
        )}
    </>
  );
}
