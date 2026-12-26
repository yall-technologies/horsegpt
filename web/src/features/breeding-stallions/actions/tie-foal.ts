"use server";
import { getBreeding, updateBreeding } from "@/lib/data/breeding";
import { TEXT } from "../config/limits";
import { id, refuse, text, type Result } from "../domain/form";
import { keepFoal } from "../services/keep-foal";
import { saved } from "../services/saved";

const YEAR_DIGITS = 4;

/** Gives a foaled breeding its foal: one already in My horses, or a new one by name. */
export async function tieFoal(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding"), existing = id(f, "foal"), name = text(f, "foal_name", TEXT.name);
  const b = breeding ? (await getBreeding(breeding)).row : null;
  if (!b?.foaled_on || b.status !== "foaled") return refuse("Record the foaling first.");
  if (b.foal_animal_id) return refuse("This breeding already has its foal.");
  if (!existing && !name) return refuse("Pick the foal, or type a name.");
  const foal = await keepFoal(b, { existing, name: name ?? "", sex: b.foal_sex ?? "unknown", color: b.foal_color, year: Number(b.foaled_on.slice(0, YEAR_DIGITS)) });
  if (!foal.ok) return refuse(foal.error);
  const u = await updateBreeding(b.id, { foal_animal_id: foal.id });
  return u.ok ? saved("Saved. The foal is tied to its sire and dam.") : refuse(u.error);
}
