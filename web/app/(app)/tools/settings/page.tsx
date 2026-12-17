import type { Metadata } from "next";
import { UnitsSwitch } from "@/components/tools/units-switch";
import { BackLink } from "@/components/tools/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getUnits } from "@/lib/data/tools";
import { formatDistance, formatHeight, formatLength, formatSpeed, formatWeight } from "@/lib/units-system";

export const metadata: Metadata = { title: "Units" };

export default async function UnitsPage() {
  const units = await getUnits();
  return (
    <>
      <BackLink />
      <PageHeader title="Units" sub="Pick how HorseGPT shows weights, distances, speeds and heights. It's saved to your account." />
      <div className="grid max-w-2xl gap-4">
        <Card><UnitsSwitch current={units} /></Card>
        <Card tone="cream">
          <h2 className="mb-2">How things look now</h2>
          <ul className="grid gap-1 text-[15px]" data-testid="units-preview">
            <li>A 1,100 lb horse: <span className="num font-semibold">{formatWeight(1100, units)}</span></li>
            <li>A 5 mile trail ride: <span className="num font-semibold">{formatDistance(8046.72, units)}</span></li>
            <li>A fence line of 30 metres: <span className="num font-semibold">{formatLength(30, units)}</span></li>
            <li>A gallop at 12 metres a second: <span className="num font-semibold">{formatSpeed(12, units)}</span></li>
            <li>A 15.2 hand horse: <span className="num font-semibold">{formatHeight(62, units)}</span></li>
          </ul>
        </Card>
      </div>
    </>
  );
}
