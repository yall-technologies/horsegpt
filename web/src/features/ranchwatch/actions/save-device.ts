"use server";
import { redirect } from "next/navigation";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, maybe, num, pick, say, signed, text, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { FIELD, HOLDS, KIND, KINDS, QUIET_MOST, STATES } from "../config/limits";
import { firstLow } from "../domain/device-now";
import { loadRules } from "../services/load-rules";

/** Adds a tank, fence, gate or other device, or changes one. A new tank or fence with no low level gets the usual one. */
export async function saveDevice(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), kind = pick(f, "kind", KINDS), name = text(f, "name", FIELD.name);
  if (!kind) return say(false, LOST);
  if (!name) return say(false, "Give it a name, like North tank.");
  const holds = num(f, "holds"), low = signed(f, "low_at"), high = signed(f, "high_at"), quiet = whole(f, "quiet_hours"), lat = signed(f, "lat"), lng = signed(f, "lng");
  if (typedButBad(f, "holds", holds) || typedButBad(f, "low_at", low) || typedButBad(f, "high_at", high)) return say(false, "Type the levels as numbers.");
  if (low !== null && high !== null && low >= high) return say(false, "The low level has to be under the high one.");
  if (typedButBad(f, "quiet_hours", quiet) || (quiet !== null && (quiet < 1 || quiet > QUIET_MOST))) return say(false, "Type the hours as a number, 1 or more.");
  const filled = row ? null : firstLow(kind, holds, await loadRules());
  const r = await saveRow("ranchwatch_devices", row, {
    kind, name, farm_id: id(f, "farm_id"), parcel_id: id(f, "parcel_id"), camera_id: id(f, "camera_id"), unit: words(f, "unit", FIELD.unit), holds: HOLDS.includes(kind) ? holds : null,
    low_at: low ?? filled, high_at: high, quiet_hours: quiet, state_wanted: maybe(f, "state_wanted", STATES[KIND[kind].by] ?? []),
    supplier: words(f, "supplier", FIELD.supplier), supplier_phone: words(f, "supplier_phone", FIELD.phone), lat, lng: lat === null ? null : lng, notes: words(f, "notes", FIELD.note),
    status: ticked(f, "retired") ? "retired" : "active",
  });
  if (r.ok && !row) redirect(`/ranch/watch/${r.id}`);
  return after(r, "Saved.", "/ranch/watch", "/ranch/watch/[id]");
}
