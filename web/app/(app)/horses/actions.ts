"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";

export type AddState = { error?: string };

const clip = (v: FormDataEntryValue | null, n: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, n) : null;
};
const SEXES = ["mare", "stallion", "gelding", "filly", "colt", "unknown"];

// "Add to my horses" on a registry horse: saves a copy in the member's own horses (existing animals table),
// linked to the registry record. The member's own records are free on every plan.
export async function addRegistryHorse(_: AddState, form: FormData): Promise<AddState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const ref = clip(form.get("ref"), 80);
  const name = clip(form.get("name"), 120);
  if (!ref || !name) return { error: "This horse is missing its registry record. Search for it again." };
  const year = Number(form.get("foaled"));
  const sex = String(form.get("sex") ?? "").toLowerCase();
  const sb = await supabaseServer();
  const { data: existing } = await sb.from("animals").select("id").eq("owner_id", me.userId).eq("registry_ref", ref).limit(1);
  if (!existing?.length) {
    const { error } = await sb.from("animals").insert({
      name, registry_ref: ref, breed: clip(form.get("breed"), 60), color: clip(form.get("color"), 40),
      sex: SEXES.includes(sex) ? sex : null, foal_year: year >= 1950 && year <= 2100 ? year : null,
    });
    if (error) return { error: "The horse wasn't added. Check your signal and try again." };
  }
  revalidatePath("/horses");
  redirect(`/horses/${encodeURIComponent(ref)}?name=${encodeURIComponent(name)}&added=1`);
}
