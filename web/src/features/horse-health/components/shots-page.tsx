import Link from "next/link";
import { Sheet } from "@/components/care/sheet";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { todayIn } from "@/lib/care-dates";
import { callName, listCurrentHorses } from "@/lib/data/care";
import { listShotRecords } from "@/lib/data/shots";
import { SOURCES as PARASITE_SOURCES } from "@/lib/parasite";
import { shotsFor } from "@/lib/shots-view";
import { COGGINS_STATE_NOTE } from "@/lib/vaccines";
import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { healthLists } from "../data/lists";
import { shotRules } from "../data/shot-rules";
import { HorseShotsCard } from "./horse-shots";
import { ShotForm } from "./shot-form";
import { SourceLinks } from "./source-links";

const YEAR = "yyyy".length;

/** Core and risk-based vaccines for each horse, how long the Coggins counts, and deworming by fecal egg count. */
export async function ShotsPage() {
  const [tz, horses, recs, rules, lists] = await Promise.all([getTz(), listCurrentHorses(), listShotRecords(), shotRules(), healthLists()]);
  const today = todayIn(tz), core = rules.vaccines.filter((v) => v.core).map((v) => v.name), { eggs } = rules;
  const sources = [...lists.sources.vaccine, ...PARASITE_SOURCES.map((s) => ({ label: s.label, url: s.url, checkedOn: null }))];
  const form = <ShotForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={today} vaccines={rules.vaccines} cogginsMonths={rules.cogginsMonths} />;
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Vaccines, deworming and Coggins" sub={<>What each horse has had and what is due next. Your vet decides what your horse needs. <Link href="/health/medicine">Medicine plans</Link> are on their own page.</>}
        action={horses.rows.length > 0 ? <Sheet label="Log a shot, count or test" title="Log a shot, count or test" variant="primary">{form}</Sheet> : undefined} />
      <div className="grid max-w-4xl gap-6">
        {recs.state === "missing" ? <NotSwitchedOn what="Vaccine records" />
          : recs.state === "error" ? <ErrorState title="Records didn't load." body="It may be a weak signal. Reload the page to try again." />
          : horses.rows.length === 0 ? <EmptyState icon="horse" title="Add a horse first" body="Vaccine and deworming records belong to a horse." />
          : horses.rows.map((h) => <HorseShotsCard key={h.id} name={callName(h)} shots={shotsFor(h.id, recs.rows, today, { ageYears: h.foalYear ? Number(today.slice(0, YEAR)) - h.foalYear : null, rules })} />)}
        <section className="grid gap-2 text-[15.5px] text-muted long-text" aria-label="How these dates are worked out">
          {core.length > 0 && <p>Core vaccines (every horse): {core.join(", ")}. The AAEP says to consider every 6 months for horses under 5 or where mosquito season is long.</p>}
          <p>Egg counts: under {eggs.low} eggs per gram is a low shedder, {eggs.low} to {eggs.high} moderate, over {eggs.high} high. After a deworming, test again {eggs.recheckDays} days later: eggs should drop by more than {eggs.goodPercent}%.</p>
          <p>{COGGINS_STATE_NOTE}</p>
          <p>Sources: <SourceLinks sources={sources} />.</p>
        </section>
      </div>
    </>
  );
}
