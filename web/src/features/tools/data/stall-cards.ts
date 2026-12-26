import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import type { StallCardChoices } from "../domain/stall-card";
import { SIGN_IN } from "./shared";

// What a member put on each horse's stall card (stall_cards: a member sees and changes only their own rows).
type Row = { animal_id: string; contact_ids: string[]; provider_id: string | null; notes: string | null; show_feeding: boolean; show_medications: boolean; qr: StallCardChoices["qr"] };

/** The saved cards for these horses, by horse. A horse with none yet isn't in the answer. */
export async function stallCardChoices(horseIds: string[]): Promise<{ cards: Record<string, StallCardChoices>; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId || !horseIds.length) return { cards: {}, failed: false };
  const { data, error } = await sb.from("stall_cards").select("animal_id,contact_ids,provider_id,notes,show_feeding,show_medications,qr")
    .eq("user_id", userId).in("animal_id", horseIds);
  if (error) console.error("stallCardChoices", error.message);
  const cards = Object.fromEntries(((data ?? []) as Row[]).map((r) => [r.animal_id, {
    contactIds: r.contact_ids, vetId: r.provider_id, notes: r.notes ?? "", showFeeding: r.show_feeding, showMedications: r.show_medications, qr: r.qr,
  }]));
  return { cards, failed: Boolean(error) };
}
export async function saveStallCard(horseId: string, c: StallCardChoices): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("stall_cards").upsert({
    user_id: userId, animal_id: horseId, contact_ids: c.contactIds, provider_id: c.vetId, notes: c.notes.trim() || null,
    show_feeding: c.showFeeding, show_medications: c.showMedications, qr: c.qr,
  }, { onConflict: "user_id,animal_id" });
  if (error) return savedError(error, "saveStallCard");
  return { ok: true, id: horseId };
}
