"use server";
import { revalidatePath } from "next/cache";
import { editChecklist } from "@/lib/data/travel";
import { keyOf } from "@/lib/travel/trip";
import { packingLists } from "../data/packing-lists";
import { no, text, uuidOrNull, type FormResult } from "../domain/form";
import { PACKING_MAX } from "../domain/packing";

/** Adds what a saved list has and the trip doesn't. Nothing already packed is unticked. */
export async function addListToTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip");
  const list = (await packingLists()).rows.find((l) => l.id === text(f, "list"));
  if (!trip || !list) return no("Pick a list.");
  let added = 0;
  const r = await editChecklist(trip, (items) => {
    const have = new Set(items.map((i) => i.key));
    const more = [...new Map(list.items.map((label) => [keyOf(label), label]))].filter(([key]) => !have.has(key));
    added = more.length;
    return items.length + more.length > PACKING_MAX.items ? `A packing list holds up to ${PACKING_MAX.items} things.` : [...items, ...more.map(([key, label]) => ({ key, label, done: false }))];
  });
  if (!r.ok) return no(r.error);
  revalidatePath(`/travel/trips/${trip}`);
  return { ok: true, message: added ? `Added ${added} from ${list.name}.` : `Everything on ${list.name} is already here.` };
}
