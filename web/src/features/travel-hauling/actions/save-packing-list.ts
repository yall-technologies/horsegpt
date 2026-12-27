"use server";
import { revalidatePath } from "next/cache";
import { savePackingList } from "../data/packing-lists";
import { no, text, uuidOrNull, type FormResult } from "../domain/form";
import { PACKING_MAX, readItems } from "../domain/packing";

export async function savePackingListAction(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "name", PACKING_MAX.name);
  const items = readItems(String(f.get("items") ?? ""));
  if (!name) return no("Give the list a name.");
  if (!items.length) return no("Type at least one thing to pack, one on each line.");
  const r = await savePackingList(uuidOrNull(f, "list"), name, items);
  if (!r.ok) return no(r.error);
  revalidatePath("/travel/packing");
  return { ok: true, id: r.id, message: `Saved ${name}.` };
}
