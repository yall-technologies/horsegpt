import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getHorseAccess } from "@/lib/data/horses";
import { getMe, supabaseServer } from "@core/supabase/server";
import { EditHorseForm, LockNotice } from "@features/my-horses";
import { identityRules, loadLocked, loadPlace } from "@features/my-horses/server";
import { HorsePrivacyForm } from "@/components/horses/horse-privacy-form";
import { horseAudiences } from "@/lib/data/horse-privacy";
import { ButtonLink, EmptyState } from "@core/ui";

export const metadata: Metadata = { title: "Edit horse" };

export default async function EditHorse({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const { id } = await params;
  const { name } = await searchParams;
  const ref = decodeURIComponent(id).slice(0, 80);
  const back = `/horses/${encodeURIComponent(ref)}${name ? `?name=${encodeURIComponent(name)}` : ""}`;
  const access = await getHorseAccess(ref);
  if (!access.animalId) {
    if (/^a-/.test(ref)) notFound();
    return (
      <EmptyState icon="horse" title="Add this horse to your horses first" body="Registry details can't be changed here. Add the horse to your horses, then you can edit your copy, add a photo and add papers.">
        <ButtonLink href={back} variant="secondary">Back to the horse</ButtonLink>
      </EmptyState>
    );
  }
  if (!access.canEdit) {
    return (
      <EmptyState icon="lock" title="Only owners and editors can change this horse" body="Ask an owner to give you Can edit on the horse's People tab.">
        <ButtonLink href={back} variant="secondary">Back to the horse</ButtonLink>
      </EmptyState>
    );
  }
  const sb = await supabaseServer();
  const { data } = await sb.from("animals").select("id,species,name,barn_name,breed,sex,color,foal_year,sire,dam,markings,sale_status,foaled_on,jobs,owner_id,registry_ref,updated_at").eq("id", access.animalId).maybeSingle();
  if (!data) notFound();
  const [privacy, place, me, rules, locked] = await Promise.all([horseAudiences(access.animalId), loadPlace(access.animalId), getMe(), identityRules(), loadLocked(access.animalId)]);
  // A place that is linked to a page is not typed text, so it gets no box. A helper who may not see the place gets none either.
  const placeBox = place ? !place.href : data.owner_id === me?.userId;
  return (
    <div className="mx-auto grid max-w-[640px] gap-5">
      <div className="grid gap-1">
        <h1 className="text-[26px] leading-tight">Edit {data.barn_name || data.name}</h1>
        <p className="text-muted">Changes show on the horse&rsquo;s page right away. Every change is kept in the <Link href={`/horses/${encodeURIComponent(ref)}/history${name ? `?name=${encodeURIComponent(name)}` : ""}`}>horse&rsquo;s history</Link>.</p>
      </div>
      <LockNotice target={`a-${data.id}`} name={data.barn_name || data.name} locked={locked}
        now={{ registered_name: data.name, foaled: data.foaled_on ?? data.foal_year?.toString(), breed: data.breed, color: data.color, sex: data.sex, sire: data.sire, dam: data.dam, record: data.registry_ref }} />
      <EditHorseForm seen={data.updated_at} locked={locked} id={access.animalId} back={back} horse={{ ...data, lives_at_text: place?.href ? null : place?.text }} placeBox={placeBox} colors={rules.colors} />
      <HorsePrivacyForm animalId={access.animalId} rows={privacy.rows} />
    </div>
  );
}
