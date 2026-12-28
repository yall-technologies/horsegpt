import type { Metadata } from "next";
import Link from "next/link";
import { shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { loadMyStallions } from "@/lib/data/my-stallions";
import { familyBookings, loadWatches, WatchHelping, WatchNotices, WatchVet } from "@features/breeding-stallions/server";
import { breedingRules } from "@/lib/breeding/settings";
import { dueFrom } from "@/lib/breeding/dates";
import { FOAL_WATCH_SOURCES, watchGroup } from "@/lib/breeding/foal-watch";
import { boardItem, listBreedingRecords, listBreedings, myHorses } from "@/lib/data/breeding";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { GuidanceNote } from "@/components/breeding/bits";
import { MareCard } from "./_parts/mare-card";

export const metadata: Metadata = { title: "Foal watch" };

// Foal watch: every mare of mine in the foal-watch window  or past her due date, what her signs say,
// and the one-tap places to log a sign and set night checks. Mares due soon are listed as coming up.
export default async function FoalWatchPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [found, horses, stallions, rules, watches] = await Promise.all([listBreedings(), myHorses(), loadMyStallions(), breedingRules(), loadWatches()]);
  const all = { ...found, rows: (await familyBookings(found.rows)).mine };
  const mine = new Set([...horses.rows, ...stallions.rows].map((h) => h.id));
  const records = await listBreedingRecords([...mine]);
  const items = all.rows.map((b) => boardItem(b, records.rows, mine, today, rules)).filter((i) => i.side === "mare" && i.count);
  const watch = items.filter((i) => watchGroup(i.count, rules.watchDays) === "watch").sort((a, b) => (a.count!.daysToDue - b.count!.daysToDue));
  const soon = items.filter((i) => watchGroup(i.count, rules.watchDays) === "soon").sort((a, b) => (a.count!.daysToDue - b.count!.daysToDue));
  const now = new Date();
  const anyMare = horses.rows.length > 0;
  const helps = watches.rows.some((w) => w.level === 1);

  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Foal watch" sub="Mares close to foaling: log what you see and know how close she is." />
      <WatchNotices watches={watches.rows} now={now} tz={tz} today={today} />
      {watches.state === "error" && <ErrorState title="Alarms and watch teams can't be read right now" body="Don't count on this screen for an alarm. Check on your mare and try again in a minute." />}
      {watches.state === "ok" && <WatchHelping watches={watches.rows} today={today} />}
      {all.state === "error" ? <ErrorState title="Your breedings can't be read right now" body="Nothing is lost. Try again in a minute." />
        : all.state === "missing" ? <EmptyState icon="heart" title="Breeding records aren't switched on yet" body="They're being set up. Your horses and care records are safe." action={{ label: "See my horses", href: "/horses" }} />
        : (
          <>
            <WatchVet />

            {!watch.length && !soon.length && !helps && (
              <EmptyState icon="heart" title="No mares on foal watch right now"
                body={items.length || all.rows.length ? `A mare shows here from ${rules.typical - rules.early} days before her due date. Mares due within ${rules.watchDays} days show as coming up.` : anyMare ? "Track a breeding and HorseGPT counts down to the due date and starts the foal watch before it." : "Add your mare to My horses first, then track her breeding."}
                action={anyMare ? { label: "Track a breeding", href: "/breeding/new" } : { label: "Add a horse", href: "/horses" }} />
            )}

            {watch.length > 0 && (
              <section aria-labelledby="on-h" className="grid gap-4">
                <h2 id="on-h">On watch ({watch.length})</h2>
                <ul className="grid gap-4">{watch.map((it) => <li key={it.breeding.id}><MareCard it={it} records={records.rows} now={now} tz={tz} today={today} /></li>)}</ul>
              </section>
            )}

            {soon.length > 0 && (
              <section aria-labelledby="soon-h" className="grid gap-3">
                <h2 id="soon-h">Coming up</h2>
                <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
                  {soon.map((it) => {
                    const lb = it.lastBredOn!;
                    return (
                      <li key={it.breeding.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                        <div className="min-w-0">
                          <p className="font-semibold long-text">{it.mareLabel}</p>
                          <p className="text-[15px] text-muted num">{it.count!.words} · foal watch from {shortDate(dueFrom(lb, rules).foalWatch, today)}</p>
                        </div>
                        <div className="flex flex-wrap gap-x-5">
                          <Link href={`/breeding/watch/${it.breeding.id}`} className="inline-flex min-h-12 items-center font-semibold">Team and alarm</Link>
                          <Link href={`/breeding/${it.breeding.id}`} className="inline-flex min-h-12 items-center font-semibold">Open her timeline</Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <GuidanceNote>Signs and numbers vary from mare to mare. Use this to know when to look, and let your vet&apos;s plan come first.</GuidanceNote>
            <section aria-labelledby="src-h" className="grid gap-1 text-[15px] text-muted">
              <h2 id="src-h" className="text-[17px]">Where the numbers come from</h2>
              <ol className="grid gap-1">
                {FOAL_WATCH_SOURCES.map((s, i) => (
                  <li key={s.id} className="long-text"><span className="num">{i + 1}. </span><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>: {s.supports}</li>
                ))}
              </ol>
            </section>
          </>
        )}
    </div>
  );
}
