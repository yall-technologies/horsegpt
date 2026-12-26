"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import { NUMBER_KINDS, isOneOf } from "../domain/horse-words";
import { numberRefused, type NumberState } from "../domain/number-words";

export async function addNumber(_: NumberState, form: FormData): Promise<NumberState> {
  const kind = String(form.get("kind") ?? "");
  const value = String(form.get("value") ?? "").trim().slice(0, TEXT.number);
  if (!isOneOf(NUMBER_KINDS, kind)) return { ok: false, message: "Pick what kind of number it is." };
  if (!value) return { ok: false, message: "Type the number." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("animal_identifier_add", { p_animal: String(form.get("animal") ?? ""), p_kind: kind, p_value: value,
    p_registry: String(form.get("registry") ?? "").trim().slice(0, TEXT.registry) || null });
  if (error) return { ok: false, message: numberRefused(error.code) };
  if (!data) return { ok: false, message: "That number is already on this horse." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "The number is on the horse." };
}
