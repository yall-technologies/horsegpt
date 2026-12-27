"use server";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { after, saveRow } from "@core/data/rows";
import { day, id, num, pick, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { acresOf, cornersFrom } from "@core/map/shape";
import { FIELD, keysOf, LAND_USE } from "../config/limits";

const TENTHS = 10, STATE = /^[A-Z]{2}$/, LINK = /^https:\/\/[^ ]+$/;
const kindOf = (use: string) => (use === "arena" ? "arena" : use === "pasture" || use === "hay" ? "pasture" : "ranch");

/** Adds a piece of land or changes one. Acres left blank are measured from the drawn shape. */
export async function saveParcel(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "parcel_label", FIELD.name), use = pick(f, "land_use", keysOf(LAND_USE)), typed = num(f, "acres"), rowId = id(f, "id");
  const state = text(f, "state", FIELD.short).toUpperCase(), link = words(f, "owner_source_url", FIELD.url);
  if (!name) return say(false, "Name the land, like Home place.");
  if (!use) return say(false, "Pick what the land is used for.");
  if (typedButBad(f, "acres", typed)) return say(false, "Type the acres as a number, like 160.");
  if (state && !STATE.test(state)) return say(false, "Use the two letters for the state, like TX.");
  if (link && !LINK.test(link)) return say(false, "The link has to start with https://");
  const corners = cornersFrom(text(f, "map_json", FIELD.map));
  const { userId } = await db();
  const r = await saveRow("acrebook_parcels", rowId, {
    ...(rowId ? { status: f.get("archived") ? "archived" : "active" } : { owner_id: userId }), parcel_label: name, land_use: use, kind: kindOf(use),
    acres: typed ?? (corners.length ? Math.round(acresOf(corners) * TENTHS) / TENTHS : null), map_json: corners.length ? { corners } : {}, farm_id: id(f, "farm_id"),
    parcel_number: words(f, "parcel_number", FIELD.short), county: words(f, "county", FIELD.short), state: state || null, address: words(f, "address", FIELD.address),
    owner_name: words(f, "owner_name", FIELD.line), owner_contact: words(f, "owner_contact", FIELD.contact), owner_source: words(f, "owner_source", FIELD.line), owner_source_url: link,
    owner_checked_on: day(f, "owner_checked_on"), notes: words(f, "notes", FIELD.long),
  });
  if (r.ok && !rowId) redirect(`/acres/${r.id}`);
  return after(r, "The land is saved.", "/acres", "/acres/[id]");
}
