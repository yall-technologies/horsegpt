import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { PageHeader } from "@core/ui";
import { OffspringSection } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "Offspring" };

/** One mare's or stallion's foals on HorseGPT, the posts that tag them, and what is coming up for them. */
export default async function HorseOffspring({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> }) {
  const [{ id }, { before }] = await Promise.all([params, searchParams]);
  const ref = decodeURIComponent(id);
  const [access, { horse }] = await Promise.all([getHorseAccess(ref), getHorse(ref)]);
  if (!access.animalId || !horse) notFound();
  return (
    <div className="mx-auto grid w-full max-w-[900px] grid-cols-[minmax(0,1fr)] gap-5">
      <BackLink href={`/horses/a-${access.animalId}`}>Back to the horse</BackLink>
      <PageHeader title={horse.callName || horse.name} sub="Foals on HorseGPT and the posts about them." />
      <OffspringSection parentId={access.animalId} parentName={horse.name} sex={horse.sex} before={before} />
    </div>
  );
}
