import type { Metadata } from "next";
import Link from "next/link";
import { BlanketPanel } from "@/components/barn/blanket-panel";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { WeatherView } from "@/components/riding/weather";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { getSettings } from "@/lib/data/riding";
import { getTz } from "@core/config/tz";
import { barnWeather } from "@/lib/weather";
import { HomePage as RanchSkyPage } from "@features/ranchsky/server";

export const metadata: Metadata = { title: "Weather" };

export default async function WeatherPage() {
  const [s, tz] = await Promise.all([getSettings(), getTz()]);
  const result = s.barn ? await barnWeather(s.barn.lat, s.barn.lon, todayIn(tz)) : null;
  return (
    <>
      <PageHeader title="Weather at the barn" sub={s.barn ? <>For {s.barn.label}. <Link href="/settings#barn">Change</Link></> : "Current conditions, the next 3 days, and heat or cold warnings with horse-care tips."} />
      {s.state === "missing" ? <NotSwitchedOn what="Weather at the barn" /> : (
        <div className="grid max-w-3xl gap-5">
          <WeatherView barn={s.barn} result={result} units={s.units} />
          <BlanketPanel result={result} />
          <p className="text-[14.5px] text-muted">From the US National Weather Service (US barns only), updated about every 15 minutes. Care tips are general advice; your vet knows your horse best.</p>
        </div>
      )}
      <div className="mt-8"><RanchSkyPage /></div>
    </>
  );
}
