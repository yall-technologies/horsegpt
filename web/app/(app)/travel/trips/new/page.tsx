import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { TripForm } from "@/components/travel/trip-form";
import { Icon, PageHeader } from "@core/ui";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listTrailers } from "@/lib/data/travel";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Plan a trip" };

export default async function NewTripPage() {
  const tz = await getTz();
  const [horses, trailers] = await Promise.all([listHorses(), listTrailers()]);
  return (
    <div className="mx-auto grid max-w-[720px] gap-2">
      <TzCookie current={tz} />
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      <PageHeader title="Plan a trip" sub="You get a packing list and a papers check for each horse. You can change the list after." />
      <TripForm today={todayIn(tz)} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} trailers={trailers.rows} />
    </div>
  );
}
