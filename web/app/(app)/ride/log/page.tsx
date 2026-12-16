import type { Metadata } from "next";
import { LogForm } from "@/components/ride/log-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Log a session" };

export default async function LogPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const sp = await searchParams;
  const [horses, tz] = await Promise.all([listHorses(), getTz()]);
  const opts = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  return (
    <>
      <PageHeader title="Log a session" sub="A ride, lesson, workout, trail ride or rest day that already happened." />
      <Card className="max-w-3xl">
        <LogForm horses={opts} today={todayIn(tz)} defaultHorse={opts.some((h) => h.id === sp.horse) ? sp.horse : undefined} />
      </Card>
    </>
  );
}
