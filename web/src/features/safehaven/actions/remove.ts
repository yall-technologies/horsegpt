"use server";
import { redirect } from "next/navigation";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

const TABLES = { horse: "safehaven_cases", note: "safehaven_notes", foster: "safehaven_fosters", retiree: "safehaven_retirees", ask: "safehaven_help" } as const;
/** Removes one saved row. A horse takes its notes with it; an agreement already answered stays with both sides. */
export async function removeSafeRow(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), what = String(f.get("what") ?? "");
  if (!row || !Object.hasOwn(TABLES, what)) return say(false, LOST);
  const r = await dropRow(TABLES[what as keyof typeof TABLES], row);
  if (r.ok && what === "horse") redirect("/rescue/office");
  return after(r, "Removed.", "/rescue/office", "/rescue/office/[id]", "/rescue/office/fosters", "/rescue/retired", "/rescue/help");
}
