"use server";
import { revalidatePath } from "next/cache";
import { isYmd, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type InspectionResult = { ok: boolean; error?: string };

/** Records an inspection that already happened: the date comes off the certificate, and the horse needs a brand on file. */
export async function recordInspectionAction(form: FormData): Promise<InspectionResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to record a brand inspection." };
  const animal = String(form.get("animal") ?? "").trim();
  if (!UUID_RE.test(animal) || animal === me.userId) return { ok: false, error: "Pick a horse." };
  const on = String(form.get("inspected_on") ?? "").trim();
  if (!isYmd(on)) return { ok: false, error: "Enter the date on the inspection certificate." };
  if (on > todayIn(await getTz())) return { ok: false, error: "The inspection date can't be in the future." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("brandbook_marks").update({ status: "inspected", inspected_on: on })
    .eq("animal_id", animal).eq("owner_id", me.userId).select("id");
  if (error) return { ok: false, error: "The inspection didn't save. Try again." };
  if (!data?.length) return { ok: false, error: "Add this horse's brand first, then record the inspection." };
  revalidatePath("/brands");
  return { ok: true };
}
