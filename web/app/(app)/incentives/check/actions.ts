"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type NominateState = { ok?: boolean; message?: string; error?: string };

const PAID = ["unpaid", "partial", "paid", "not_needed"];

// Save a nomination record for one of my horses (horsegpt.program_enrollments). It's the member's own record of
// what they nominated and paid; it doesn't enter anything with the program. RLS: only editors of the horse can add.
export async function saveNomination(_: NominateState, form: FormData): Promise<NominateState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again, then save." };
  const animal = String(form.get("animal_id") ?? "");
  const program = String(form.get("program_name") ?? "").trim().slice(0, 120);
  const year = Number(form.get("year"));
  const paid = String(form.get("paid_status") ?? "unpaid");
  if (!/^[0-9a-f-]{36}$/i.test(animal)) return { error: "Pick one of your horses first." };
  if (program.length < 2) return { error: "This program is missing its name. Check the horse again." };
  if (!Number.isInteger(year) || year < 1980 || year > new Date().getUTCFullYear() + 2) return { error: "Enter the nomination year, like 2025." };
  if (!PAID.includes(paid)) return { error: "Pick whether it's paid." };
  const sb = await supabaseServer();
  const { data: mine } = await sb.from("animals").select("id").eq("id", animal).eq("owner_id", me.userId).limit(1);
  if (!mine?.length) return { error: "You can only save nominations for your own horses." };
  const { data: had } = await sb.from("program_enrollments").select("id,program_name,year").eq("animal_id", animal).limit(200);
  if ((had ?? []).some((e) => String(e.program_name ?? "").toLowerCase() === program.toLowerCase() && Number(e.year) === year)) {
    return { ok: true, message: `${program} ${year} is already in this horse's records.` };
  }
  const { error } = await sb.from("program_enrollments").insert({ animal_id: animal, program_name: program, year, paid_status: paid });
  if (error) {
    const notBuilt = ["42P01", "PGRST205", "PGRST204", "42703"].includes(error.code ?? "");
    return { error: notBuilt ? "Saving nominations isn't switched on yet. Nothing was lost." : "That didn't save. Check your signal and try again." };
  }
  revalidatePath("/incentives/check");
  revalidatePath("/horses/[id]", "page");
  return { ok: true, message: `${program} ${year} saved to this horse's records.` };
}
