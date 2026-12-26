import type { Metadata } from "next";
import { PlanBuilder } from "../components/ride/plan-builder";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { rideList } from "../data/lists";
import { loadPlanLists } from "../data/plan-lists";
import { totalMinutes } from "../domain/sessions";

export const newPlanMetadata: Metadata = { title: "New training plan" };

export async function NewPlanPage() {
  const [horses, tz, lists, templates] = await Promise.all([listHorses(), getTz(), loadPlanLists(), rideList("plan_template")]);
  return (
    <>
      <PageHeader title="New training plan" sub="Pick what to do each day. It repeats every week of the plan." />
      {lists.failed || templates.failed ? (
        <ErrorState title="The exercise list didn't load." body="Reload the page to try again." />
      ) : (
        <Card className="max-w-4xl">
          <PlanBuilder horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} lists={{
            exercises: lists.exercises.map((e) => ({ key: e.key, label: e.label, detail: e.detail })),
            sessions: lists.sessions.map((s) => ({ key: s.key, label: s.label, minutes: totalMinutes(s.detail.steps) })),
            groups: lists.groups,
            templates: templates.rows.map((t) => ({ key: t.key, label: t.label, subject: t.detail.subject ?? "horse", weeks: t.detail.weeks ?? 1, about: t.detail.about ?? "", items: t.detail.items ?? [] })),
          }} />
        </Card>
      )}
    </>
  );
}
