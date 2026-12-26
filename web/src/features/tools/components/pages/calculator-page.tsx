import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BodyConditionCalc } from "../calculators/body-condition";
import { DewormerCalc } from "../calculators/dewormer";
import { FeedCalc } from "../calculators/feed";
import { FoalingCalc } from "../calculators/foaling";
import { FootingCalc } from "../calculators/footing";
import { HeightCalc } from "../calculators/height";
import { TrailerCalc } from "../calculators/trailer";
import { WaterCalc } from "../calculators/water";
import { WeightCalc } from "../calculators/weight";
import { BackLink } from "../back-link";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { getUnits } from "../../data/units";
import { latestWeights } from "../../data/latest-weights";
import { callName, listHorses } from "@/lib/data/care";
import { ToolHorseScope } from "../horse-link";
import { CALCULATORS } from "../../domain/catalog";
import { getTz } from "@core/config/tz";
import { unitsLabel } from "@/lib/units-system";

export async function calculatorMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: CALCULATORS.find((c) => c.slug === slug)?.title ?? "Calculator" };
}

// One calculator per page, so each has its own link. Other calculators listed underneath.
export async function CalculatorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const calc = CALCULATORS.find((c) => c.slug === slug);
  if (!calc) notFound();
  const [units, horses] = await Promise.all([getUnits(), listHorses()]);
  const weights = await latestWeights(horses.rows.map((h) => h.id));
  const opts = horses.rows.map((h) => ({ id: h.id, name: callName(h), weightLb: weights[h.id]?.lb ?? null, weightOn: weights[h.id]?.on ?? null }));
  const today = todayIn(await getTz());
  const body = {
    weight: <WeightCalc units={units} />, "body-condition": <BodyConditionCalc />, feed: <FeedCalc units={units} />, water: <WaterCalc units={units} />,
    dewormer: <DewormerCalc units={units} />, height: <HeightCalc units={units} />, trailer: <TrailerCalc units={units} />,
    foaling: <FoalingCalc today={today} />, footing: <FootingCalc units={units} />,
  }[calc.slug];
  return (
    <>
      <BackLink />
      <PageHeader title={calc.title} sub={<>{calc.body} Showing {unitsLabel(units)}. <Link href="/tools/settings">Change units</Link>.</>} />
      <div className="grid max-w-3xl gap-6">
        <Card key={units}>{["weight", "body-condition", "feed", "water", "dewormer"].includes(calc.slug) ? <ToolHorseScope horses={opts} units={units}>{body}</ToolHorseScope> : body}</Card>
        <nav aria-label="Other calculators">
          <h2 className="mb-2 text-[17px]">Other calculators</h2>
          <ul className="flex flex-wrap gap-2">
            {CALCULATORS.filter((c) => c.slug !== slug).map((c) => (
              <li key={c.slug}><Link href={`/tools/calculators/${c.slug}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 text-[15px] font-medium text-ink no-underline hover:bg-soft">{c.title}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
