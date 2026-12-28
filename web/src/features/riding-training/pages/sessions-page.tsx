import type { Metadata } from "next";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { SessionBuilder } from "../components/sessions/session-builder";
import { SessionCard, type SessionView } from "../components/sessions/session-card";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { cleanSteps } from "../domain/sessions";

export const sessionsMetadata: Metadata = { title: "Timed sessions" };

export async function SessionsPage() {
  const rules = await loadRideRules();
  if (!rules.on.sessions) {
    return (
      <>
        <PageHeader title="Timed sessions" />
        <EmptyState icon="calendar" title="This is switched off right now" body="Timed sessions will be back when they are switched on again." />
      </>
    );
  }
  const list = await rideList("session");
  const sessions: SessionView[] = list.rows.map((s) => ({
    id: s.id, key: s.key, name: s.label, about: s.detail.about ?? "", steps: cleanSteps(s.detail.steps), mine: s.mine, shared: s.isPublic,
  }));
  return (
    <>
      <PageHeader title="Timed sessions" sub="Walk, trot and canter sets by the clock. Stop early if your horse is tired or sore." />
      {list.failed ? <ErrorState title="The sessions didn't load." body="Reload the page to try again." /> : (
        <div className="grid gap-4">
          {sessions.length ? (
            <ul className="grid items-start gap-3 md:grid-cols-2" aria-label="Sessions">
              {sessions.map((s) => <SessionCard key={s.id} s={s} track={rules.on.tracking} />)}
            </ul>
          ) : <EmptyState icon="calendar" title="No sessions yet" body="Build your first one below: add a step for each gait and how long it lasts." />}
          <Card className="grid max-w-3xl gap-3">
            <h2>Build your own</h2>
            <SessionBuilder />
          </Card>
        </div>
      )}
    </>
  );
}
