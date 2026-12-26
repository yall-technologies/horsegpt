import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { cardRefused, type ReadCard } from "../domain/card";

type Values = Extract<ReadCard, { ok: true }>["values"];

/** Makes a card's link. The database checks the member owns the horse, the switch and Admin's limits. */
export async function createCard(animal: string, v: Values, contacts: string[]): Promise<{ ok: true; token: string } | { ok: false; message: string }> {
  const { data, error } = await (await supabaseServer()).rpc("horse_card_make", { p_animal: animal, p_label: v.label, p_parts: v.parts, p_contacts: contacts, p_note: v.note, p_ends_on: v.ends_on });
  return error ? { ok: false, message: cardRefused(error.message) } : { ok: true, token: data as string };
}
