import type { Metadata } from "next";
import Link from "next/link";
import { todayIn, shortDate, longDate } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { breedingRules } from "@features/breeding-stallions/server";
import { averageCycle, dueFrom, nextHeat, type BreedingRules } from "@/lib/breeding/dates";
import { watchGroup } from "@/lib/breeding/foal-watch";
import {
  boardItem, boardOrder, horseLabel, isMareLike, listBreedingRecords, listBreedings, myHorses, myStallions, soonest, methodLabel,
  type BoardItem,
} from "@/lib/data/breeding";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { QuickCheck } from "@/components/breeding/action-form";
import { DueCountdown, StatusBadge, daysWords } from "@/components/breeding/bits";
import { addCheckAction } from "./actions";

export const metadata: Metadata = { title: "Breeding" };

// The breeding board: the one or two things due soonest first, then this season's mares, my stallions and tools.
export default async function BreedingPage({ searchParams }: { searchParams: Promise<{ season?: string; requested?: string; checked?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const thisYear = Number(today.slice(0, 4));
  const season = /^\d{4}$/.test(sp.season ?? "") ? Number(sp.season) : null;
  const [all, horses, stallions, rules] = await Promise.all([listBreedings(), myHorses(), myStallions(), breedingRules()]);
  const mine = new Set([...horses.rows, ...stallions.rows].map((h) => h.id));
  const records = await listBreedingRecords([...mine]);
  const seasons = [...new Set([thisYear + 1, thisYear, ...all.rows.map((b) => b.season_year)])].sort((a, b) => b - a);
  // The board shows live breedings from any season (a mare bred last spring foals this one), else the picked season.
  const live = (s: string) => s === "booked" || s === "bred" || s === "in_foal";
  const shown = all.rows.filter((b) => (season ? b.season_year === season : live(b.status) || b.season_year >= thisYear || (b.status === "foaled" && b.foaled_on && b.foaled_on >= `${thisYear - 1}-07-01`)));
  const items = shown.map((b) => boardItem(b, records.rows, mine, today, rules)).sort(boardOrder);
  const top = soonest(items, today, 2, rules);
  const onWatch = all.rows.filter((b) => live(b.status)).map((b) => boardItem(b, records.rows, mine, today, rules)).filter((i) => i.side === "mare" && watchGroup(i.count, rules.watchDays) === "watch").length;
  const mares = horses.rows.filter((h) => h.sex === "mare");
  const anyMare = horses.rows.some((h) => isMareLike(h));
  const bredMares = new Set(all.rows.filter((b) => live(b.status)).map((b) => b.mare_animal_id));
  const openMares = mares.filter((m) => !bredMares.has(m.id));
  const heats = new Map<string, string[]>();
  for (const r of records.rows) if (r.kind === "heat_cycle") heats.set(r.animal_id, [...(heats.get(r.animal_id) ?? []), r.occurred_on]);

  const checked = sp.checked ? items.find((i) => i.breeding.id === sp.checked) ?? null : null;
  const failed = all.state === "error";
  const off = all.state === "missing";

  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      <PageHeader title="Breeding" sub="Due dates, checks, stallions and planning."
        action={<ButtonLink href="/breeding/new" variant="primary" icon="plus">Track a breeding</ButtonLink>} />
      {checked?.lastCheck && (
        <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">
          <span className="font-semibold">Saved. </span>{checked.mareLabel}: {checked.lastCheck.title?.replace(/^./, (c) => c.toLowerCase()) ?? "check logged"}.
          {checked.next ? ` Next: ${checked.next.label.toLowerCase()} on ${shortDate(checked.next.on, today)}, on the calendar.` : ""}
          {" "}<Link href={`/breeding/${checked.breeding.id}`}>Open her timeline</Link>
        </p>
      )}
      {sp.requested && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Request sent. The stallion side sees it under their bookings.</p>}

      {failed ? <ErrorState title="Your breedings can't be read right now" body="Nothing is lost. Try again in a minute." />
        : off ? <EmptyState icon="heart" title="Breeding records aren't switched on yet" body="They're being set up. Your horses and care records are safe." action={{ label: "See my horses", href: "/horses" }} />
        : (
          <>
            <Link href="/breeding/watch" className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
              <Icon name="eye" className="text-teal" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Foal watch</span>
                <span className="block text-[15px] text-muted num">{onWatch ? `${onWatch} mare${onWatch === 1 ? "" : "s"} on watch now` : "No mares on watch now. Open it to log signs."}</span>
              </span>
              <Icon name="chevronRight" className="text-muted" />
            </Link>

            {top.length > 0 && (
              <section aria-labelledby="next-h" className="grid gap-3">
                <h2 id="next-h">Coming up first</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {top.map((t) => {
                    const it = items.find((i) => i.breeding.id === t.breedingId);
                    return (
                      <Card key={`${t.breedingId}-${t.what}`} className="grid gap-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[15px] text-muted">{t.label}</p>
                            <p className="text-[19px] font-bold long-text">{t.what}</p>
                            <p className="num"><span className="font-semibold">{shortDate(t.on, today)}</span> · {daysWords(t.days)}</p>
                          </div>
                          <span className={t.tone === "due" ? "rounded-[10px] bg-gold-soft px-2 py-1 text-[13px] font-semibold text-gold-ink" : "rounded-[10px] bg-teal-soft px-2 py-1 text-[13px] font-semibold text-teal-dark"}>
                            {t.tone === "check" ? "Check" : t.tone === "due" ? "Due date" : "Foal watch"}
                          </span>
                        </div>
                        {t.tone === "check" && it?.breeding.mare_animal_id && t.days <= 3
                          ? <QuickCheck action={addCheckAction} breedingId={t.breedingId} back="/breeding" kind={/ultrasound/i.test(t.what) ? "ultrasound" : "pregnancy_check"} />
                          : <Link href={`/breeding/${t.breedingId}`} className="inline-flex min-h-11 items-center gap-1 font-semibold">Open {t.label}&apos;s timeline<Icon name="chevronRight" size={18} /></Link>}
                      </Card>
                    );
                  })}
                </div>
              </section>
            )}

            <section aria-labelledby="mares-h" className="grid gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 id="mares-h">{season ? `${season} season` : "This season"}</h2>
                <nav aria-label="Season" className="flex flex-wrap gap-1.5 text-[15px]">
                  <Link href="/breeding" aria-current={!season ? "page" : undefined} className={pill(!season)}>Now</Link>
                  {seasons.slice(0, 4).map((y) => <Link key={y} href={`/breeding?season=${y}`} aria-current={season === y ? "page" : undefined} className={pill(season === y)}>{y}</Link>)}
                </nav>
              </div>
              {!items.length ? (
                <EmptyState icon="heart" title={season ? `Nothing tracked for ${season}` : "No breedings tracked yet"}
                  body={anyMare ? "Track a breeding and HorseGPT counts down to the due date, plans the 14, 30 and 60-day checks and puts them on the calendar." : "Add your mare to My horses first, then track her breeding here."}
                  action={anyMare ? { label: "Track a breeding", href: "/breeding/new" } : { label: "Add a horse", href: "/horses" }} />
              ) : (
                <ul className="grid gap-3">
                  {items.map((it) => <li key={it.breeding.id}><BoardCard it={it} today={today} rules={rules} /></li>)}
                </ul>
              )}
            </section>

            {openMares.length > 0 && !season && (
              <section aria-labelledby="open-h" className="grid gap-3">
                <h2 id="open-h">Mares not bred yet</h2>
                <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
                  {openMares.map((m) => {
                    const h = heats.get(m.id);
                    const nh = h?.[0] ? nextHeat(h[0], today, averageCycle(h) ?? rules.cycleDays) : null;
                    return (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                        <div className="min-w-0">
                          <p className="font-semibold long-text">{horseLabel(m)}</p>
                          <p className="text-[15px] text-muted num">{nh ? `Next heat likely ${shortDate(nh.on, today)} (${shortDate(nh.from, today)} to ${shortDate(nh.to, today)})` : "No heat logged yet"}</p>
                        </div>
                        <Link href={`/breeding/new?mare=${m.id}`} className="inline-flex min-h-11 items-center font-semibold">Track her breeding</Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        )}

      <section aria-labelledby="stal-h" className="grid gap-3">
        <h2 id="stal-h">My stallions</h2>
        {stallions.state === "error" ? <ErrorState title="Your stallions can't be read right now" body="Try again in a minute." />
          : !stallions.rows.length ? <p className="text-[15px] text-muted">No stallions in My horses. A horse marked as a stallion shows here with his bookings, collections and shipments.</p>
          : (
            <ul className="grid gap-2 md:grid-cols-2">
              {stallions.rows.map((s) => {
                const bookings = all.rows.filter((b) => b.stallion_animal_id === s.id && b.season_year >= thisYear).length;
                return (
                  <li key={s.id}>
                    <Link href={`/breeding/stallion/${s.id}`} className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold long-text">{horseLabel(s)}</span>
                        <span className="block text-[15px] text-muted num">{bookings} booking{bookings === 1 ? "" : "s"} this season</span>
                      </span>
                      <Icon name="chevronRight" className="text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
      </section>

      <section aria-labelledby="tools-h" className="grid gap-3">
        <h2 id="tools-h">Plan a foal</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Link href="/breeding/plan" className="grid content-start gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side md:p-5">
            <span className="font-semibold">Plan a cross</span>
            <span className="text-[15px] text-muted">Two pedigrees side by side, shared ancestors and the foal&apos;s inbreeding.</span>
          </Link>
          <Link href="/breeding/color" className="grid content-start gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side md:p-5">
            <span className="font-semibold">Foal color calculator</span>
            <span className="text-[15px] text-muted">Each color&apos;s chance, with the genes behind it.</span>
          </Link>
        </div>
      </section>
    </div>
  );
}

const pill = (on: boolean) => `inline-flex min-h-11 items-center rounded-full border px-3.5 font-semibold no-underline ${on ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`;

function BoardCard({ it, today, rules }: { it: BoardItem; today: string; rules: BreedingRules }) {
  const b = it.breeding;
  const lb = it.lastBredOn;
  return (
    <Link href={`/breeding/${b.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side md:grid-cols-[1fr_auto] md:items-start md:p-5">
      <div className="grid min-w-0 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[19px] font-bold long-text">{it.mareLabel}</span>
          <StatusBadge status={b.status} />
          {it.side === "stallion" && <span className="text-[14px] text-muted">(your stallion&apos;s booking)</span>}
        </div>
        <p className="text-[15px] text-muted long-text">
          {b.recipient_name ? `Carried by ${b.recipient_name} · ` : ""}× {it.stallionLabel} · {methodLabel(b.method)}{lb ? ` · last bred ${shortDate(lb, today)}` : ""}
        </p>
        {it.count && lb ? <div className="mt-2 max-w-md"><DueCountdown compact count={it.count} due={{ ...dueFrom(lb, rules), ...(it.due ? { due: it.due } : {}) }} today={today} /></div> : null}
        {b.status === "foaled" && b.foaled_on && <p className="mt-1">Foaled {longDate(b.foaled_on)}{b.foal_sex && b.foal_sex !== "unknown" ? `: ${b.foal_sex}` : ""}{b.foal_color ? `, ${b.foal_color.toLowerCase()}` : ""}</p>}
      </div>
      <div className="grid gap-1 text-[15px] md:min-w-56 md:text-right">
        {it.next ? <><span className="text-muted">Next check</span><span className="font-semibold">{it.next.label}</span><span className="num">{shortDate(it.next.on, today)} · {daysWords(Math.round((Date.parse(it.next.on) - Date.parse(today)) / 86_400_000))}</span></>
          : it.lastCheck ? <><span className="text-muted">Last check</span><span className="font-semibold">{it.lastCheck.title ?? "Check"}</span><span className="num">{shortDate(it.lastCheck.occurred_on, today)}</span></>
          : b.status === "booked" ? <span className="text-muted">Add the breeding dates when she&apos;s bred</span> : null}
      </div>
    </Link>
  );
}
