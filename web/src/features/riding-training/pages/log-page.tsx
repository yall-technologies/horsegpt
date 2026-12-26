import type { Metadata } from "next";
import { LogForm } from "../components/ride/log-form";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { GpxImport } from "../components/ride-page/gpx-import";
import { loadRideRules } from "../data/load-rules";
import { loadLogOptions } from "../data/log-options";

export const logMetadata: Metadata = { title: "Log a session" };

export async function LogPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const sp = await searchParams;
  const [horses, tz, options, rules] = await Promise.all([listHorses(), getTz(), loadLogOptions(), loadRideRules()]);
  const opts = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  return (
    <>
      <PageHeader title="Log a session" sub="A ride, lesson, workout, trail ride or rest day that already happened." />
      <Card className="max-w-3xl">
        <LogForm {...options} horses={opts} today={todayIn(tz)} defaultHorse={opts.some((h) => h.id === sp.horse) ? sp.horse : undefined} />
      </Card>
      {rules.on.files && <Card className="mt-4 max-w-3xl"><GpxImport horses={opts} /></Card>}
    </>
  );
}
