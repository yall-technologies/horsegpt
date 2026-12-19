import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getHorseAccess } from "@/lib/data/horses";
import { supabaseServer } from "@core/supabase/server";
import { HorseEditForm } from "./horse-edit-form";
import { OfflineOutbox } from "./offline-outbox";
import { HorsePrivacyForm } from "./horse-privacy-form";
import { horseAudiences } from "@/lib/data/horse-privacy";
import { ButtonLink, EmptyState } from "@core/ui";
import { REF_TEXT } from "../domain/text-limits";
import { wordLists } from "../services/word-lists";

export const editHorseMetadata: Metadata = { title: "Edit horse" };

export async function EditHorsePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const { id } = await params;
  const { name } = await searchParams;
  const ref = decodeURIComponent(id).slice(0, REF_TEXT);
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
  const { data } = await sb.from("animals").select("id,name,barn_name,breed,sex,color,foal_year,sire,dam,markings,sale_status").eq("id", access.animalId).maybeSingle();
  if (!data) notFound();
  const [privacy, words] = await Promise.all([horseAudiences(access.animalId), wordLists()]);
  return (
    <div className="mx-auto grid max-w-[640px] gap-5">
      <div className="grid gap-1">
        <h1 className="text-[26px] leading-tight">Edit {data.barn_name || data.name}</h1>
        <p className="text-muted">Changes show on the horse&rsquo;s page right away. Every change is kept in the horse&rsquo;s history.</p>
      </div>
      <OfflineOutbox kind="horse_update"><HorseEditForm back={back} values={data as Parameters<typeof HorseEditForm>[0]["values"]} words={words} /></OfflineOutbox>
      <HorsePrivacyForm animalId={access.animalId} rows={privacy.rows} />
    </div>
  );
}
