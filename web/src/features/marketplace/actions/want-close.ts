"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { id, LOST, say, text, type FormResult } from "../domain/form";

/** Found it, or close it. */
export async function wantCloseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const want = id(f, "id");
  if (!want) return say(false, LOST);
  const found = text(f, "found") === "yes";
  const r = await change("want_close", { p_id: want, p_found: found });
  if (!r.ok) return say(false, r.error);
  revalidatePath("/market/wanted");
  return say(true, found ? "Marked as found." : "Your wanted ad is closed.");
}
