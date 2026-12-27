"use server";
import { redirect } from "next/navigation";
import { after, saveRow } from "@core/data/rows";
import { id, num, pick, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { acresOf, cornersFrom, middleOf } from "@core/map/shape";
import { FIELD, FIELD_USE, keysOf } from "../config/limits";

const TENTHS = 10;
/** Adds a field or changes one. Acres left blank are measured from the drawn shape. */
export async function saveField(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "name", FIELD.name), use = pick(f, "field_use", keysOf(FIELD_USE)), typed = num(f, "acres"), rest = whole(f, "rest_days"), rowId = id(f, "id");
  if (!name) return say(false, "Name the field, like North pasture.");
  if (!use) return say(false, "Pick what the field is used for.");
  if (typedButBad(f, "acres", typed)) return say(false, "Type the acres as a number, like 12.5.");
  if (typedButBad(f, "rest_days", rest)) return say(false, "Type the rest days as a number, like 28.");
  const corners = cornersFrom(text(f, "map_json", FIELD.map)), mid = middleOf(corners);
  const acres = typed ?? (corners.length ? Math.round(acresOf(corners) * TENTHS) / TENTHS : null);
  const r = await saveRow("hayfield_fields", rowId, {
    name, field_use: use, acres, rest_days: rest, crop: words(f, "crop", FIELD.name), notes: words(f, "notes", FIELD.long), farm_id: id(f, "farm_id"),
    ...(f.has("parcel_id") ? { parcel_id: id(f, "parcel_id") } : {}),
    map_json: corners.length ? { corners } : {}, lng: mid?.[0] ?? null, lat: mid?.[1] ?? null,
    ...(rowId ? { status: f.get("retired") ? "retired" : "active" } : {}),
  });
  if (r.ok && !rowId) redirect(`/hay/fields/${r.id}`);
  return after(r, "The field is saved.", "/hay", "/hay/fields/[id]");
}
