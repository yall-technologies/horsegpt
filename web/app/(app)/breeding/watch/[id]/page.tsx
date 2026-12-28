import type { Metadata } from "next";
import Link from "next/link";
import { shortDate, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { breedingRules } from "@/lib/breeding/settings";
import { siteUrl } from "@core/email/send";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { phoneAlertsOn } from "@features/app-shell/server";
import { WatchRaise, WatchRefresh } from "@features/breeding-stallions";
import {
  loadDevice, loadPastAlarms, loadWatches, WatchAlarm, WatchDevice, WatchDue, WatchPast, WatchTeam, WatchVet,
} from "@features/breeding-stallions/server";
import { findWatchPeople } from "./find-people";

export const metadata: Metadata = { title: "Her foal watch" };

// One mare's watch: the alarm, the people it calls and her alarm device. Built to be read half asleep in a barn.
export default async function MareWatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tz = await getTz();
  const today = todayIn(tz);
  const found = await loadWatches(id);
  const watch = found.rows[0];
  const back = <p><Link href="/breeding/watch" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Foal watch</Link></p>;

  if (!watch) {
    return (
      <div className="mx-auto grid max-w-[900px] gap-6">
        {back}
        {found.state === "error" ? <ErrorState title="Her watch can't be read right now" body="If she is foaling, don't wait for this screen: call your helpers and your vet." />
          : <EmptyState icon="heart" title={found.state === "missing" ? "Foal watch teams aren't switched on yet" : "No watch here"}
              body="You may have been taken off this watch, or the breeding was removed." action={{ label: "Back to foal watch", href: "/breeding/watch" }} />}
      </div>
    );
  }

  const runs = watch.level === 2;
  const [rules, past, device, site, phones] = await Promise.all([breedingRules(), loadPastAlarms(watch.breeding_id), runs ? loadDevice(watch.breeding_id) : null, siteUrl(), phoneAlertsOn().catch(() => false)]);
  const now = new Date();
  const heardAt = device?.heard_at ?? null;
  const heardDay = heardAt ? ymdIn(heardAt, tz) : null;
  const heard = heardAt && heardDay ? `${timeIn(heardAt, tz)}${heardDay === today ? "" : ` on ${shortDate(heardDay, today)}`}` : null;
  const { alarm_id, alarm_at } = watch;

  return (
    <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-6">
      <WatchRefresh />
      {back}
      {alarm_id && alarm_at
        ? <WatchAlarm watch={{ ...watch, alarm_id, alarm_at }} now={now} tz={tz} />
        : (
          <>
            <PageHeader title={watch.mare_name ?? "Her foal watch"} sub={watch.stallion_name ? `Foal by ${watch.stallion_name}` : undefined} />
            {!watch.foaled_on && <WatchRaise breedingId={watch.breeding_id} />}
          </>
        )}
      <p className="rounded-[12px] border border-line bg-side px-3 py-3">{phones
        ? "Alarms show inside HorseGPT, and on phones with phone alerts turned on in HorseGPT. Texts are off, so keep this page open."
        : "Alarms show inside HorseGPT. Phone alerts and texts are off, so keep this page open."}</p>
      <WatchDue watch={watch} rules={rules} today={today} />
      <WatchVet />
      <WatchTeam watch={watch} find={findWatchPeople} />
      {runs && <WatchDevice watch={watch} device={device} site={site} heard={heard} />}
      <WatchPast watch={watch} past={past} tz={tz} today={today} />
      {runs && <p><Link href={`/breeding/${watch.breeding_id}`} className="inline-flex min-h-12 items-center gap-1 font-semibold">Open her timeline<Icon name="chevronRight" size={18} /></Link></p>}
    </div>
  );
}
