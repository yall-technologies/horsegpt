"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { paperRefused, type Said } from "../domain/papers";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The member's own steps on a test: the sample was mailed, or never mind. */
export async function stepDna(_: Said, form: FormData): Promise<Said> {
  const order = String(form.get("order") ?? "");
  const step = form.get("step") === "stop" ? "stop" : "sent";
  const day = String(form.get("day") ?? "");
  if (!ownRef(order)) return { ok: false, message: "Reload the page and try again." };
  if (step === "sent" && !DAY.test(day)) return { ok: false, message: "Pick the day you mailed it." };
  const { error } = await (await supabaseServer()).rpc("horse_dna_step", { p_order: order, p_step: step, p_day: step === "sent" ? day : null });
  if (error) return { ok: false, message: error.message.includes("HG_STEP") && step === "sent" ? "Pick a day between when you asked and today." : paperRefused(error.message) };
  revalidatePath("/horses", "layout");
  return { ok: true, message: step === "stop" ? "Stopped. Nothing was ordered." : "Saved. You get a notice when the result is in." };
}
