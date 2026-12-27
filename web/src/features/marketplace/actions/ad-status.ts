"use server";
import { revalidatePath } from "next/cache";
import { getMyListing, setListingStatus } from "@/lib/data/market";
import { isUuid, LISTING_STATUSES, type ListingStatus } from "@/lib/market/core";
import { holdAdPhotos } from "../services/hold-ad-photos";
import { readAdPhotos } from "../services/read-ad-photos";

type Done = { ok: boolean; message: string } | null;

/** Puts an ad up, takes it down, or marks it pending or sold. */
export async function adStatus(_: Done, form: FormData): Promise<Done> {
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as ListingStatus;
  if (!isUuid(id) || !LISTING_STATUSES.includes(status)) return { ok: false, message: "That change wasn't understood." };
  if (status === "active") await readAdPhotos(id, ((await getMyListing(id)).listing?.photos ?? []).map((p) => p.path));
  const r = await setListingStatus(id, status);
  if (!r.ok && r.held) await holdAdPhotos(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/market/mine");
  revalidatePath(`/market/${id}`);
  const words: Record<string, string> = { active: "The ad is live.", pending: "Marked sale pending.", sold: "Marked sold. Congratulations.", withdrawn: "The ad is taken down. You can put it back live any time." };
  return { ok: true, message: words[status] ?? "Updated." };
}
