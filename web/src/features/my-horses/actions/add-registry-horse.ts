"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { normalizeBreed } from "@/lib/horse-names";
import { SEXES, clip } from "../domain/horse-actions-shared";
import { BREED_TEXT, FOAL_YEAR_MAX, FOAL_YEAR_MIN, NAME_TEXT, REF_TEXT, SHORT_TEXT } from "../domain/text-limits";

export type AddState = { error?: string };


// "Add to my horses" on a registry horse: saves a copy in the member's own horses (existing animals table),
// linked to the registry record. The member's own records are free on every plan.
export async function addRegistryHorse(_: AddState, form: FormData): Promise<AddState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const ref = clip(form.get("ref"), REF_TEXT);
  const name = clip(form.get("name"), NAME_TEXT);
  if (!ref || !name) return { error: "This horse is missing its registry record. Search for it again." };
  const year = Number(form.get("foaled"));
  const sex = String(form.get("sex") ?? "").toLowerCase();
  const sb = await supabaseServer();
  const { data: existing } = await sb.from("animals").select("id").eq("owner_id", me.userId).eq("registry_ref", ref).limit(1);
  if (!existing?.length) {
    const { error } = await sb.from("animals").insert({
      name, registry_ref: ref, breed: normalizeBreed(clip(form.get("breed"), BREED_TEXT)), color: clip(form.get("color"), SHORT_TEXT),
      sex: SEXES.includes(sex) ? sex : null, foal_year: year >= FOAL_YEAR_MIN && year <= FOAL_YEAR_MAX ? year : null,
    });
    if (error) return { error: "The horse wasn't added. Check your signal and try again." };
  }
  revalidatePath("/horses");
  redirect(`/horses/${encodeURIComponent(ref)}?name=${encodeURIComponent(name)}&added=1`);
}
