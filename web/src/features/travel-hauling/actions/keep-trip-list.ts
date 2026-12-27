"use server";
import { revalidatePath } from "next/cache";
import { getTrip } from "@/lib/data/travel";
import { savePackingList } from "../data/packing-lists";
import { no, text, type FormResult } from "../domain/form";
import { PACKING_MAX } from "../domain/packing";

export async function keepTripListAction(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "name", PACKING_MAX.name);
  const trip = await getTrip(text(f, "trip"));
  if (!trip) return no("That trip isn't there any more.");
  if (!name) return no("Give the list a name.");
  const r = await savePackingList(null, name, trip.checklist.map((i) => i.label));
  if (!r.ok) return no(r.error);
  revalidatePath("/travel/packing");
  revalidatePath(`/travel/trips/${trip.id}`);
  return { ok: true, id: r.id, message: `Saved as ${name}. Pick it when you plan your next trip.` };
}
