"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { id, say, type FormResult } from "../domain/form";

const LOST = "That animal isn't on your list any more.";
export async function deleteAnimalAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stock = id(f, "id");
  if (!stock) return say(false, LOST);
  const r = await change<boolean>("stock_delete", { p_id: stock });
  if (!r.ok) return say(false, r.error);
  revalidatePath("/stock", "layout");
  redirect("/stock?deleted=1");
}
