"use server";
import { addPerson } from "../data/trip-people";
import { dayOrNull, text, uuidOrNull, type FormResult } from "../domain/form";
import { isKey, PERSON_ROLES } from "../domain/words";
import { NAME_MAX, refresh } from "../server/trip-people-shared";

export async function addPersonAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), role = f.get("role"), member = f.get("who") === "member";
  if (!trip || !isKey(PERSON_ROLES, role)) return { ok: false, message: "Pick what they're doing on the trip." };
  const userId = member ? uuidOrNull(f, "user") : null;
  const name = member ? null : text(f, "name", NAME_MAX);
  if (member && !userId) return { ok: false, message: "Search for them and pick a name first." };
  if (!member && !name) return { ok: false, message: "Type their name." };
  const r = await addPerson(trip, { userId, name, role, until: member ? dayOrNull(f, "until") : null });
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, id: r.id, message: member ? "Asked. They'll see it in their notifications." : `Added ${name}.` };
}
