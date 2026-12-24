import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { Sheet } from "@/components/care/sheet";
import { DoubleDoses } from "@/components/health/double-doses";
import { PlanForm, Plans, WithdrawalNote } from "@/components/health/meds-panel";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { myName, recentGiven } from "@/lib/data/medicine";
import { listDoubleDoses } from "@/lib/data/double-doses";
import { planViews } from "@/lib/data/medicine-view";
import { MED_TEMPLATES, FOLLOW_VET, sourcesFor } from "@/lib/med-templates";
import { WITHDRAWAL_SOURCES, clearance } from "@/lib/withdrawal";
import { getTz } from "@core/config/tz";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Medicine" };

// Medicine for every horse: plans (one or many horses at once), next doses, missed doses, who gave what,
// named series filled in from the label, and days until clear for competition.
export default async function MedicinePage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [med, me, recent, horses] = await Promise.all([planViews(null), myName(), recentGiven(120), listHorses()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const doubles = await listDoubleDoses(horses.rows.map((h) => h.id));
  const active = med.plans.filter((p) => !p.finished);
  const finished = med.plans.filter((p) => p.finished);
  // Last day each drug was given to each horse.
  const last = new Map<string, { horseId: string; drug: string; on: string }>();
  for (const r of recent.rows) { const k = `${r.horseId}:${r.drug.toLowerCase()}`; const c = last.get(k); if (!c || r.on > c.on) last.set(k, { horseId: r.horseId, drug: r.drug, on: r.on }); }
  const clear = [...last.values()].filter((x) => names.has(x.horseId)).map((x) => ({ ...x, c: clearance(x.drug, x.on, today) }))
    .sort((a, b) => Number(b.c.known && !b.c.clear) - Number(a.c.known && !a.c.clear) || b.on.localeCompare(a.on));
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Medicine" sub={<>Every horse&apos;s medicine plans in one place. <Link href="/health/shots">Vaccines, deworming and Coggins</Link> are on their own page.</>}
        action={med.horses.length > 0 ? (
          <Sheet label="Start a medicine plan" title="Start a medicine plan" variant="primary"><PlanForm horses={med.horses} today={today} /></Sheet>
        ) : undefined} />
      <div className="grid max-w-4xl gap-8">
        {med.state === "missing" ? <NotSwitchedOn what="Medicine plans" />
          : med.state === "error" ? <ErrorState title="Medicine plans didn't load." body="It may be a weak signal. Reload the page to try again." />
          : med.horses.length === 0 ? <EmptyState icon="horse" title="Add a horse first" body="Medicine plans belong to a horse. Add one on the horses page." />
          : (
            <>
              {doubles.failed && <p role="alert" className="error-box">The double dose check didn&apos;t load. Reload the page before you give anything.</p>}
              <DoubleDoses rows={doubles.rows} names={Object.fromEntries(names)} />
              {med.failed && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft p-3">Some doses didn&apos;t load. Reload the page to try again.</p>}
              <section aria-labelledby="h-active" className="grid gap-3">
                <h2 id="h-active">Plans in progress</h2>
                {active.length === 0 ? <EmptyState icon="bell" title="No plans in progress" body="Start a plan, or pick a named series like Adequan to fill in the label dose. Each dose goes on the calendar." />
                  : <Plans plans={active} showHorse myName={me} />}
                {finished.length > 0 && (
                  <details className="rounded-[16px] border border-line bg-card p-4">
                    <summary className="cursor-pointer text-[17px] font-semibold">Finished plans ({finished.length})</summary>
                    <div className="mt-3"><Plans plans={finished} showHorse myName={me} /></div>
                  </details>
                )}
              </section>

              <section aria-labelledby="h-clear" className="grid gap-3">
                <h2 id="h-clear">Competition clearance</h2>
                <p className="text-muted">Days until the published detection time has passed, from the last dose given in the last 4 months.</p>
                {clear.length === 0 ? <p className="text-muted">No medicine has been given lately, so there is nothing to wait out.</p> : (
                  <ul className="grid gap-2">
                    {clear.map((x) => (
                      <li key={`${x.horseId}:${x.drug}`} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-4 py-3">
                        <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{names.get(x.horseId)}</span>: {x.drug}, last given {longDate(x.on)}</span>
                        {x.c.known ? (x.c.clear ? <Badge tone="ok">Clear</Badge> : <Badge tone="warn">{x.c.daysLeft} more day{x.c.daysLeft === 1 ? "" : "s"}</Badge>) : <Badge tone="neutral">Ask your vet</Badge>}
                        <span className="w-full text-[15.5px] text-muted">{x.c.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <WithdrawalNote />
                <p className="text-[15px] text-muted">Source: {WITHDRAWAL_SOURCES.map((s) => <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>)} ({need(WITHDRAWAL_SOURCES[0], "WITHDRAWAL_SOURCES[0]").checked}). Only drugs on that list have a number here. Anything else says &quot;Ask your vet&quot;.</p>
              </section>

              <section aria-labelledby="h-series" className="grid gap-3">
                <h2 id="h-series">Named series</h2>
                <p className="text-muted long-text">{FOLLOW_VET} Pick one in the &quot;Start a medicine plan&quot; form.</p>
                <ul className="grid gap-3 md:grid-cols-2">
                  {MED_TEMPLATES.map((t) => (
                    <li key={t.key}>
                      <Card className="h-full">
                        <h3 className="text-[17px]">{t.name}</h3>
                        <p className="long-text mt-1">{t.label}</p>
                        <p className="mt-2 text-[15px] text-muted">{sourcesFor(t).map((s, i) => <span key={s.id}>{i > 0 && "; "}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)}</p>
                      </Card>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
      </div>
    </>
  );
}
