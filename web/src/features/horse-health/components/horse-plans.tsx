import Link from "next/link";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { myName } from "@/lib/data/medicine";
import { WITHDRAWAL_WARNING } from "@/lib/withdrawal";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { planViews } from "../services/plan-views";
import { PlanSheet } from "./plan-sheet";
import { Plans } from "./plans";

/** One horse's medicine plans, on its care page. */
export async function HorsePlans({ horse }: { horse: { id: string; name: string } }) {
  const [medicine, me] = await Promise.all([planViews(horse.id), myName()]);
  return (
    <section id="medications" aria-labelledby="h-meds" className="min-w-0 scroll-mt-4">
      <div className="mb-3 flex flex-wrap items-center gap-3"><h2 id="h-meds" className="flex-1">Medicine plans</h2><PlanSheet horses={medicine.horses} horse={horse} /></div>
      {medicine.state === "missing" ? <NotSwitchedOn what="Medicine plans" />
        : medicine.state === "error" ? <ErrorState title="Medicine plans didn't load." body="It may be a weak signal. Reload the page to try again." />
        : medicine.plans.length === 0 ? <EmptyState icon="bell" title={`No medicine plans for ${horse.name}`} body="Start a plan with the medicine, how many doses and how far apart. Each dose goes on the calendar and shows here to tick off." /> : (
          <>
            {medicine.failed && <p role="alert" className="mb-3 rounded-[12px] border border-error-line bg-error-soft p-3">Some doses didn&apos;t load. Reload the page to try again.</p>}
            <Plans plans={medicine.plans} myName={me} />
            <div className="mt-3 grid gap-2"><p className="text-[15.5px] text-muted long-text">{WITHDRAWAL_WARNING}</p>
              <p><Link href="/health/medicine">All horses: medicine, competition clearance and series</Link> · <Link href="/health/shots">Vaccines, deworming and Coggins</Link></p></div>
          </>
        )}
    </section>
  );
}
