"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { liveNumbers } from "@core/policy/live";
import { US_STATES } from "@core/config/states";
import { saveListing } from "@/lib/data/market";
import { isSection, KIND_PICK, priceModesFor, priceToCents, type PriceMode } from "@/lib/market/core";
import { readAdRows } from "../domain/ad-rows";
import { say, TEXT, text, type FormResult } from "../domain/form";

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
  let saved = 0;
  let stopped = "";
  for (const row of rows) {
    const cents = priceToCents(row.price);
    const r = await saveListing({
      id: randomUUID(), kind: pick.kind, status: "draft", title: row.title.slice(0, TEXT.line), description: null,
      price_cents: cents, price_mode: cents ? mode(["fixed", "adoption_fee"]) : mode(["call", "free"]),
      animal_id: null, registry_horse_id: null, profile_id: null, breed: null, sex: null, color: null, foal_year: null, height_hands: null,
      disciplines: [], sire: null, dam: null, city: row.city.slice(0, TEXT.short) || null, state: row.state || null,
      details: pick.category ? { category: pick.category } : {}, photos: [], video_url: null, share_records: false,
    }, true);
    if (!r.ok) { stopped = r.error; break; }
    saved += 1;
  }
  revalidatePath("/market/mine");
  if (stopped) return say(false, saved ? "Some were saved as drafts, then it stopped. Look in My ads before you send the rest." : stopped);
  return say(true, "Saved as drafts. Open My ads to add photos and publish them.");
}
