import type { Metadata } from "next";
import { UnitsSwitch } from "../units-switch";
import { BackLink } from "../back-link";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { getUnits } from "../../data/units";
import { formatDistance, formatHeight, formatLength, formatSpeed, formatWeight } from "@/lib/units-system";

export const unitsMetadata: Metadata = { title: "Units" };

const EXAMPLE = { horseLb: 1100, rideM: 8046.72, fenceM: 30, gallopMps: 12, heightIn: 62 };

export async function UnitsPage() {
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
            <li>A 1,100 lb horse: <span className="num font-semibold">{formatWeight(EXAMPLE.horseLb, units)}</span></li>
            <li>A 5 mile trail ride: <span className="num font-semibold">{formatDistance(EXAMPLE.rideM, units)}</span></li>
            <li>A fence line of 30 metres: <span className="num font-semibold">{formatLength(EXAMPLE.fenceM, units)}</span></li>
            <li>A gallop at 12 metres a second: <span className="num font-semibold">{formatSpeed(EXAMPLE.gallopMps, units)}</span></li>
            <li>A 15.2 hand horse: <span className="num font-semibold">{formatHeight(EXAMPLE.heightIn, units)}</span></li>
          </ul>
        </Card>
      </div>
    </>
  );
}
