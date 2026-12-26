"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTz } from "@core/config/tz";
import { getMe, supabaseServer } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { readHorse } from "../domain/horse-form";
import { horsePage } from "@/lib/horse-ref";
import { insertHorse } from "../services/save-horse";

export type AddHorseState = { error?: string; field?: string };

/** Add a horse to my horses, or to one of my farm or business pages when the form names one. Opens the new horse, or goes back to that page. */
export async function addHorse(_: AddHorseState, form: FormData): Promise<AddHorseState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const read = readHorse(form, todayIn(await getTz()));
  if (!read.ok) return { error: read.error, field: read.field };
  const slug = String(form.get("page") ?? "");
  let farmId: string | undefined;
  if (slug) {
    const sb = await supabaseServer();
    const { data } = await sb.from("profiles").select("id").eq("slug", slug).eq("owner_id", me.userId).maybeSingle();
    if (!data) return { error: "You can only add horses to your own farm or business page." };
    farmId = (data as { id: string }).id;
  }
  const saved = await insertHorse(read.values, { farmId, onlyMe: form.get("visibility") === "private" });
  if (!saved.ok) return { error: saved.error };
  revalidatePath("/horses", "layout");
  if (!slug) redirect(`${horsePage(saved.id)}?added=1`);
  revalidatePath(`/profiles/${slug}`);
  redirect(`/profiles/${slug}`);
}
