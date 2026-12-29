"use server";
import { revalidatePath } from "next/cache";
import { liveNumbers } from "@core/policy/live";
import { US_STATES } from "@core/config/states";
import { isSection, KIND_PICK, priceModesFor, priceToCents, type PriceMode } from "@/lib/market/core";
import { readAdRows } from "../domain/ad-rows";
import { say, TEXT, text, type FormResult } from "../domain/form";
import { saveAdDrafts } from "../services/save-ad-drafts";

/** Several ads at once from a pasted list. Each is saved as a draft, so nothing goes live unread. */
export async function saveAdList(_: FormResult, f: FormData): Promise<FormResult> {
  const section = text(f, "section");
  const pick = isSection(section) ? KIND_PICK.find((k) => k.section === section) : undefined;
  if (!pick) return say(false, "Pick what you're listing.");
  const { rows, bad } = readAdRows(text(f, "rows", TEXT.page), new Set(US_STATES.map(([code]) => code)));
  if (bad) return say(false, "One line can't be read. Each line needs a title of 3 letters or more, then the price, then the place.");
  const { ads_at_once_max: most } = await liveNumbers(["ads_at_once_max"]);
  if (!rows.length) return say(false, "Paste at least one line.");
  if (rows.length > most) return say(false, "That is more ads than one list can add. Send a shorter list.");
  const modes = priceModesFor(pick.kind);
  const mode = (wanted: PriceMode[]) => wanted.find((m) => modes.includes(m)) ?? modes[0] ?? "fixed";
  const saved = await saveAdDrafts(rows.map((row) => {
    const cents = priceToCents(row.price);
    return {
      kind: pick.kind, title: row.title.slice(0, TEXT.line), price_cents: cents,
      price_mode: cents ? mode(["fixed", "adoption_fee"]) : mode(["call", "free"]),
      city: row.city.slice(0, TEXT.short) || null, state: row.state || null,
      details: pick.category ? { category: pick.category } : {},
    };
  }));
  revalidatePath("/market/mine");
  if (!saved.ok) return say(false, saved.error);
  return say(true, "Saved as drafts. Open My ads to add photos and publish them.");
}
