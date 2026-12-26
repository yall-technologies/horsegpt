import Link from "next/link";
import { Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { todayIn } from "@/lib/care-dates";
import { rigChecks, rigFacts, rigs } from "../data/rigs";
import { RigAddForm } from "../components/rig-add-form";
import { RigCard } from "../components/rig-card";

export async function RigsPage() {
  const list = await rigs();
  const ids = list.rows.map((r) => r.id);
  const [facts, checks, live, tz] = await Promise.all([rigFacts(ids), rigChecks(ids), liveNumbers(["rig_due_soon_days"]), getTz()]);
  const today = todayIn(tz);
  return (
    <div className="mx-auto grid max-w-[880px] gap-5">
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      <PageHeader title="Trailers and trucks" sub="Weights, upkeep and what's coming due." />
      {list.failed && <p role="alert" className="error-box">Your trailers and trucks didn&rsquo;t load. Reload the page.</p>}
      {checks.failed && <p role="alert" className="error-box">Upkeep didn&rsquo;t load, so late items may be missing. Reload the page.</p>}
      {list.rows.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.rows.map((r) => (
            <li key={r.id} className="grid">
              <RigCard rig={r} facts={facts.get(r.id)} checks={checks.rows.filter((c) => c.equipment_id === r.id)} today={today} soonDays={live.rig_due_soon_days} />
            </li>
          ))}
        </ul>
      ) : !list.failed && <EmptyState icon="ruler" title="No trailers or trucks yet" body="Add one below to keep its weights, tires and due dates in one place." />}
      <Card className="grid gap-3">
        <h2 className="text-[20px]">Add a trailer or truck</h2>
        <RigAddForm />
      </Card>
      <p><Link href="/barn/tack" className="inline-flex min-h-11 items-center font-semibold">Photos, value and service dates are kept with your tack and equipment</Link></p>
    </div>
  );
}
