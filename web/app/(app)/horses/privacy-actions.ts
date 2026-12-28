"use server";
import { revalidatePath } from "next/cache";
import { setHorseAudience } from "@/lib/data/horse-privacy";
import { isAudience } from "@/lib/horse-privacy";
import { linksStillOut } from "@features/horse-health/server";

export type PrivacyState = { error?: string; saved?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HEALTH_GROUPS = ["medical", "regimens", "feed", "papers"];

// Owner picks who sees one kind of detail on one horse. "default" goes back to the admin default.
// The database checks the owner again (horse_set_field_audience).
export async function setHorsePrivacyAction(_: PrivacyState, f: FormData): Promise<PrivacyState> {
  const animal = String(f.get("animal_id") ?? "");
  const group = String(f.get("group_key") ?? "");
  const pick = String(f.get("audience") ?? "");
  if (!UUID.test(animal) || !/^[a-z_]{2,40}$/.test(group) || !(pick === "default" || isAudience(pick))) {
    return { error: "Reload the page and try again." };
  }
  const r = await setHorseAudience(animal, group, pick === "default" ? null : pick);
  if (!r.ok) return { error: r.error };
  revalidatePath("/horses", "layout");
  const out = pick === "owner" && HEALTH_GROUPS.includes(group) ? await linksStillOut(animal) : "";
  return { saved: ["Saved.", out].filter(Boolean).join(" ") };
}
