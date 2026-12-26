"use server";
import { change } from "../data/call";
import { id, LOST, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

/** Ride times for the runs still to come, starting this moment. */
export async function rideTimesAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const cls = id(f, "class");
  if (!cls) return said(false, LOST);
  return after(await change("class_ride_times", { p_class: cls, p_from: new Date().toISOString() }), "Ride times worked out from now.", id(f, "event"));
}
