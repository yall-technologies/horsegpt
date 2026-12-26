"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../data/shared";
import { saveStallCard } from "../data/stall-cards";
import { CARD_MOST, QR_CHOICES, type StallCardChoices } from "../domain/stall-card";
import { OFFLINE, type ToolResult } from "./shared";

export async function saveStallCardAction(horseId: string, c: StallCardChoices): Promise<ToolResult> {
  try {
    if (!isUuid(horseId)) return { ok: false, message: "That horse isn't on your list." };
    const r = await saveStallCard(horseId, {
      contactIds: (Array.isArray(c.contactIds) ? c.contactIds : []).filter(isUuid).slice(0, CARD_MOST.contacts),
      vetId: isUuid(c.vetId) ? c.vetId : null, notes: String(c.notes ?? "").slice(0, CARD_MOST.notes),
      showFeeding: c.showFeeding !== false, showMedications: c.showMedications !== false,
      qr: QR_CHOICES.find((q) => q === c.qr) ?? "text",
    });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/tools/stall-card", "layout");
    revalidatePath("/print/stall-cards");
    return { ok: true, message: "Card saved to your account." };
  } catch { return { ok: false, message: OFFLINE }; }
}
