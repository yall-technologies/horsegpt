"use server";
import { revalidatePath } from "next/cache";
import { editChecklist, getTrip } from "@/lib/data/travel";
import { keyOf } from "@/lib/travel/trip";
import { dropPackingList, packingLists, savePackingList } from "../data/packing-lists";
import { text, uuidOrNull, type FormResult } from "../domain/form";
import { PACKING_MAX, readItems } from "../domain/packing";

const no = (message: string): FormResult => ({ ok: false, message });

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

export async function dropPackingListAction(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await dropPackingList(text(f, "list"));
  if (!r.ok) return no(r.error);
  revalidatePath("/travel/packing");
  return { ok: true, message: "List deleted." };
}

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
