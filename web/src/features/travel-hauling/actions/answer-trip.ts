"use server";
import { redirect } from "next/navigation";
import { answerTrip } from "../data/trip-people";
import { uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/trip-people-shared";

export async function answerTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), yes = f.get("yes") === "1";
  if (!trip) return { ok: false, message: "Reload the page and try again." };
  const r = await answerTrip(trip, yes);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  if (!yes) redirect("/travel");
  return { ok: true, message: "You're in." };
}
