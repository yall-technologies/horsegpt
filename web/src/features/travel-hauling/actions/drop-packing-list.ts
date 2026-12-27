"use server";
import { revalidatePath } from "next/cache";
import { dropPackingList } from "../data/packing-lists";
import { no, text, type FormResult } from "../domain/form";

export async function dropPackingListAction(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await dropPackingList(text(f, "list"));
  if (!r.ok) return no(r.error);
  revalidatePath("/travel/packing");
  return { ok: true, message: "List deleted." };
}
