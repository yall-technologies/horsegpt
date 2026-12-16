import type { Metadata } from "next";
import { Tracker } from "@/components/ride/tracker";
import { callName, listHorses } from "@/lib/data/care";
import { getUnits, myCheckin } from "@/lib/data/ride";

export const metadata: Metadata = { title: "Track a ride" };

// Big Start / Pause / Finish, nothing else on the screen: works on a phone on the saddle and on a watch-size browser.
export default async function TrackPage() {
  const [horses, units, checkin] = await Promise.all([listHorses(), getUnits(), myCheckin()]);
  return (
    <>
      <h1 className="mb-3 max-[300px]:text-[18px]">Track a ride</h1>
      <Tracker horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} units={units} checkin={checkin ? { backAt: checkin.backAt } : null} />
    </>
  );
}
