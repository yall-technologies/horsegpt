"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { removeHorseShare } from "@/lib/data/barn-team";
import { OFFLINE, ShareResult, isUuid, str } from "../domain/share-actions-shared";
import { LINK_TEXT, SHORT_TEXT, TINY_TEXT } from "../domain/text-limits";

// On success the row leaves the list, so the page itself shows the result at the top (?done=...).
export async function stopShareAction(_: ShareResult | null, f: FormData): Promise<ShareResult> {
  const animal = str(f, "animal", SHORT_TEXT), kind = str(f, "kind", TINY_TEXT), id = str(f, "id", SHORT_TEXT), page = str(f, "page", LINK_TEXT);
  if (!isUuid(animal) || !isUuid(id) || (kind !== "share" && kind !== "link")) return { ok: false, message: "That share isn't on this horse." };
  let r;
  try { r = await removeHorseShare(animal, kind, id); } catch { return { ok: false, message: OFFLINE }; }
  if (!r.ok) return { ok: false, message: r.error };
  if (!page.startsWith("/horses/")) return { ok: true, message: kind === "share" ? "Stopped sharing." : "Link turned off." };
  revalidatePath(page);
  redirect(`${page}?done=${kind === "share" ? "stopped" : "link_off"}`);
}
