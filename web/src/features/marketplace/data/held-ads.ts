import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";

const SHOWN = 100;
export type HeldAd = { id: string; title: string };

/** Ads enough members reported, which nobody else sees until staff decide. Only staff can read other people's held ads. */
export async function readHeldAds(): Promise<Loaded<HeldAd>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("listings").select("id, title").not("held_at", "is", null).order("held_at").limit(SHOWN);
  return loaded((data ?? []) as HeldAd[], error, "listings");
}
