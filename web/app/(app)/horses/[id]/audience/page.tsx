import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FollowerList } from "@features/my-horses";
import { cardRules, loadAudience, loadTag } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { todayIn } from "@/lib/care-dates";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { getTz } from "@core/config/tz";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Followers and visits" };

export default async function AudiencePage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const [access, { horse }, rules] = await Promise.all([getHorseAccess(ref), getHorse(ref), cardRules()]);
  if (!access.animalId || !horse) notFound();
  const [{ canManage }, seen] = await Promise.all([loadTag(access.animalId), loadAudience(access.animalId, todayIn(await getTz()), rules.viewDays)]);
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-8">
      <div className="grid gap-5"><BackLink href={`/horses/${encodeURIComponent(ref)}`}>Back to the horse</BackLink>
        <PageHeader title="Followers and visits" sub={`Who keeps up with ${horse.callName || horse.name}.`} /></div>
      {!canManage ? <EmptyState icon="lock" title="Only owners see this" body="Ask an owner of this horse." /> : seen.failed ? <p role="alert" className="error-box">This didn&rsquo;t load. Reload the page to try again.</p> : (
        <>
          <section aria-labelledby="visits" className="grid gap-1"><h2 id="visits">Visits</h2>
            <p><span className="text-[28px] font-bold tabular-nums" data-testid="visits">{seen.opens}</span> page {seen.opens === 1 ? "visit" : "visits"} by other members in the last {rules.viewDays} days.</p><p className="text-muted">Only the count is kept, not who it was.</p></section>
          <section aria-labelledby="who" className="grid gap-3"><h2 id="who">Followers <span className="font-normal text-muted tabular-nums">{seen.followers.length}</span></h2>
            <FollowerList animalId={access.animalId} followers={seen.followers} /></section>
        </>)}
    </div>
  );
}
