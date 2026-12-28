import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import type { StallCardChoices } from "../domain/stall-card";
import { SIGN_IN } from "./shared";

// What a member put on each horse's stall card (stall_cards: a member sees and changes only their own rows).
type Row = { animal_id: string; contact_ids: string[]; provider_id: string | null; notes: string | null; show_feeding: boolean; show_medications: boolean; qr: StallCardChoices["qr"] };

/** Horses asked for in one read, so the address of the request stays short. */
const HORSES_PER_READ = 100;

/** The saved cards for these horses, by horse. A horse with none yet isn't in the answer. */
export async function stallCardChoices(horseIds: string[]): Promise<{ cards: Record<string, StallCardChoices>; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { cards: {}, failed: false };
  const cards: Record<string, StallCardChoices> = {};
  let failed = false;
  for (let from = 0; from < horseIds.length; from += HORSES_PER_READ) {
    const { data, error } = await sb.from("stall_cards").select("animal_id,contact_ids,provider_id,notes,show_feeding,show_medications,qr")
      .eq("user_id", userId).in("animal_id", horseIds.slice(from, from + HORSES_PER_READ));
    if (error) { console.error("stallCardChoices", error.message); failed = true; }
    for (const r of (data ?? []) as Row[]) {
      cards[r.animal_id] = { contactIds: r.contact_ids, vetId: r.provider_id, notes: r.notes ?? "", showFeeding: r.show_feeding, showMedications: r.show_medications, qr: r.qr };
    }
  }
  return { cards, failed };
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
