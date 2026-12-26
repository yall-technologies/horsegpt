import type { Metadata } from "next";
import { PlanBuilder } from "../components/ride/plan-builder";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";

export const newPlanMetadata: Metadata = { title: "New training plan" };

export async function NewPlanPage() {
  const [horses, tz] = await Promise.all([listHorses(), getTz()]);
  return (
    <>
      <PageHeader title="New training plan" sub="Pick what to do each day. It repeats every week of the plan." />
      <Card className="max-w-4xl"><PlanBuilder horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} /></Card>
    </>
  );
}
