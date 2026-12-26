import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { myName } from "@/lib/data/medicine";
import { FOLLOW_VET } from "@/lib/med-templates";
import { getTz } from "@core/config/tz";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { healthLists } from "../data/lists";
import { labelSourcesOf } from "../domain/lists";
import { planViews } from "../services/plan-views";
import { ClearList } from "./clear-list";
import { PlanSheet } from "./plan-sheet";
import { Plans } from "./plans";
import { SourceLinks } from "./source-links";

/** Medicine for every horse: plans, next and missed doses, who gave what, refills, named series, and days until clear to compete. */
export async function MedicinePage() {
  const [tz, med, me, lists] = await Promise.all([getTz(), planViews(null), myName(), healthLists()]);
  const active = med.plans.filter((p) => !p.finished), finished = med.plans.filter((p) => p.finished), ready = med.state === "ok" && med.horses.length > 0;
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Medicine" sub={<>Every horse&apos;s medicine plans in one place. <Link href="/health/shots">Vaccines, deworming and Coggins</Link> are on their own page.</>} action={med.horses.length > 0 ? <PlanSheet horses={med.horses} /> : undefined} />
      <div className="grid max-w-4xl gap-8">
        {med.state === "missing" ? <NotSwitchedOn what="Medicine plans" />
          : med.state === "error" ? <ErrorState title="Medicine plans didn't load." body="It may be a weak signal. Reload the page to try again." />
          : !ready && <EmptyState icon="horse" title="Add a horse first" body="Medicine plans belong to a horse. Add one on the horses page." />}
        {ready && (
          <>
            {med.failed && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft p-3">Some doses didn&apos;t load. Reload the page to try again.</p>}
            <section aria-labelledby="h-active" className="grid gap-3">
              <h2 id="h-active">Plans in progress</h2>
              {active.length === 0 ? <EmptyState icon="bell" title="No plans in progress" body="Start a plan, or pick a named series like Adequan to fill in the label dose. Each dose goes on the calendar." /> : <Plans plans={active} showHorse myName={me} />}
              {finished.length > 0 && (
                <details className="rounded-[16px] border border-line bg-card p-4">
                  <summary className="cursor-pointer text-[17px] font-semibold">Finished plans ({finished.length})</summary>
                  <div className="mt-3"><Plans plans={finished} showHorse myName={me} /></div>
                </details>
              )}
            </section>
            <ClearList names={new Map(med.horses.map((h) => [h.id, h.name]))} />
            <section aria-labelledby="h-series" className="grid gap-3">
              <h2 id="h-series">Named series</h2>
              <p className="text-muted long-text">{FOLLOW_VET} Pick one in the &quot;Start a medicine plan&quot; form.</p>
              <ul className="grid gap-3 md:grid-cols-2">
                {lists.medicines.map((t) => (
                  <li key={t.key}><Card className="h-full"><h3 className="text-[17px]">{t.name}</h3><p className="long-text mt-1">{t.label}</p><p className="mt-2 text-[15px] text-muted"><SourceLinks sources={labelSourcesOf(t)} /></p></Card></li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </>
  );
}
