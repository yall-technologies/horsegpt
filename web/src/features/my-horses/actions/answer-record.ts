"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { lockedWords } from "../domain/lock-words";
import type { StoryState } from "../domain/milestone";

const RECORD = /^[\w-]{1,40}$/;

/** "Yes, that's my horse" or "No" to one registry record. */
export async function answerRecord(_: StoryState, form: FormData): Promise<StoryState> {
  const animal = String(form.get("animal") ?? "");
  const record = String(form.get("record") ?? "");
  const same = form.get("answer") === "yes";
  const percent = Number(form.get("percent"));
  if (!ownRef(animal) || !RECORD.test(record)) return { ok: false, message: "That record isn't there any more. Reload the page." };
  const { error } = await (await supabaseServer()).rpc("horse_record_answer", { p_animal: animal, p_record: record, p_same: same, p_percent: Number.isInteger(percent) && form.get("percent") ? percent : null });
  if (error) return { ok: false, message: error.message.includes("Only an owner") ? "Only an owner can answer this." : lockedWords(error.message) ?? "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: same ? "Tied together. Its ancestors now show on the pedigree." : "Got it. That record isn't this horse." };
}
