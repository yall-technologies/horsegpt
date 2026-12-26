import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MergeForm } from "@features/my-horses";
import { appSettings, loadMerges, loadTag } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { getHorse, getHorseAccess, getMyHorses } from "@/lib/data/horses";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Same horse added twice" };

export default async function SameHorsePage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const [access, { horse }] = await Promise.all([getHorseAccess(ref), getHorse(ref)]);
  const id = access.animalId;
  if (!id || !horse) notFound();
  const [{ canManage }, mine, merges, set] = await Promise.all([loadTag(id), getMyHorses(), loadMerges(id), appSettings()]);
  const name = horse.callName || horse.name;
  const others = mine.rows.filter((h) => h.id !== id).map((h) => ({ id: h.id, label: [h.barn_name && h.barn_name !== h.name ? `${h.name} (${h.barn_name})` : h.name, h.foal_year].filter(Boolean).join(", ") }));
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-8">
      <div className="grid gap-5"><BackLink href={`/horses/${encodeURIComponent(ref)}`}>Back to the horse</BackLink>
        <PageHeader title="Same horse added twice" sub={`Put another copy of ${name} together with this one.`} /></div>
      {!canManage ? <EmptyState icon="lock" title="Only owners can do this" body="Ask an owner of this horse." />
        : mine.state === "error" || merges.state === "error" ? <p role="alert" className="error-box">Part of this page didn&rsquo;t load. Reload it before you change anything.</p>
        : <MergeForm animalId={id} name={name} others={others} merges={merges.rows} on={set.text("horse_merge_on", "true") === "true"} />}
    </div>
  );
}
