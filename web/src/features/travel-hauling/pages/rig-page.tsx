import { notFound } from "next/navigation";
import { Card, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { todayIn } from "@/lib/care-dates";
import { PlanBackLink } from "../components/plan-back-link";
import { RigCheckForm } from "../components/rig-check-form";
import { RigFactsForm } from "../components/rig-facts-form";
import { RigUpkeep } from "../components/rig-upkeep";
import { rigChecks, rigFacts, rigs } from "../data/rigs";
import { rigTypeWord } from "../services/rig-words";

export async function RigPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rig = (await rigs()).rows.find((r) => r.id === id);
  if (!rig) notFound();
  const [facts, checks, live, tz] = await Promise.all([rigFacts([id]), rigChecks([id]), liveNumbers(["rig_due_soon_days"]), getTz()]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <PlanBackLink href="/travel/rigs" label="Trailers and trucks" />
      <PageHeader title={rig.name} sub={rigTypeWord(rig.kind, facts.get(id)?.rig_type)} />
      <section aria-labelledby="up-h" className="grid gap-3">
        <h2 id="up-h" className="text-[20px]">Upkeep</h2>
        {checks.failed ? <p role="alert" className="error-box">Upkeep didn&rsquo;t load. Reload the page.</p> : <RigUpkeep checks={checks.rows} today={todayIn(tz)} soonDays={live.rig_due_soon_days} />}
      </section>
      <Card className="grid gap-3"><h2 className="text-[20px]">Write down a check</h2><RigCheckForm rigId={id} kind={rig.kind} /></Card>
      <Card className="grid gap-3"><h2 className="text-[20px]">Weights and sizes</h2><p className="text-muted">Copy these off the plate on the door or the trailer tongue. Trips use them to check the load.</p><RigFactsForm rigId={id} kind={rig.kind} facts={facts.get(id)} /></Card>
    </div>
  );
}
