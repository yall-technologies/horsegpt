"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { searchMembers } from "@/lib/data/messages";
import { addPerson, answerTrip, dropPerson } from "../data/trip-people";
import { dayOrNull, text, uuidOrNull, type FormResult } from "../domain/form";
import { isKey, PERSON_ROLES } from "../domain/words";

const NAME_MAX = 80, MIN_SEARCH = 2;
export type MembersFound = { people: { id: string; name: string; context: string | null }[]; message: string };

function refresh(trip: string | null) {
  if (trip) revalidatePath(`/travel/trips/${trip}`);
  revalidatePath("/travel");
}

export async function findMembersAction(q: string): Promise<MembersFound> {
  const term = String(q).trim().slice(0, NAME_MAX);
  if (term.length < MIN_SEARCH) return { people: [], message: "Type at least two letters of their name." };
  const r = await searchMembers(term);
  if (r.state !== "ok") return { people: [], message: "Search didn't work. Check your signal and try again." };
  return {
    people: r.rows.map((p) => ({ id: p.user_id, name: p.display_name, context: p.context })),
    message: r.rows.length ? "Pick who you mean." : "Nobody by that name. Check the spelling, or add them as just a name.",
  };
}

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

export async function answerTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), yes = f.get("yes") === "1";
  if (!trip) return { ok: false, message: "Reload the page and try again." };
  const r = await answerTrip(trip, yes);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  if (!yes) redirect("/travel");
  return { ok: true, message: "You're in." };
}

/** Takes somebody off the trip, or (with leave=1) takes yourself off. */
export async function dropPersonAction(_: FormResult, f: FormData): Promise<FormResult> {
  const person = uuidOrNull(f, "person");
  if (!person) return { ok: false, message: "Reload the page and try again." };
  const r = await dropPerson(person);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(uuidOrNull(f, "trip"));
  if (f.get("leave") === "1") redirect("/travel");
  return { ok: true, message: "Taken off the trip." };
}
