"use server";
import { redirect } from "next/navigation";
import { dropPerson } from "../data/trip-people";
import { uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/trip-people-shared";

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
