"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { id, say, type FormResult } from "@features/cattle-stock";
import { change } from "@features/cattle-stock/server";

/** Deletes a brand and takes its renewal off the calendar. Its inspections stay. */
export async function removeBrandAction(_: FormResult, f: FormData): Promise<FormResult> {
  const brand = id(f, "id");
  if (!brand) return say(false, "That brand isn't there any more.");
  const r = await change("brand_remove", { p_id: brand });
  if (!r.ok) return say(false, r.error);
  revalidatePath("/brands", "layout");
  redirect("/brands?deleted=1");
}
