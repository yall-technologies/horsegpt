import "server-only";
import { landRights, mineOnly } from "@/lib/data/land-rights";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { COLS, type Foster } from "./rows";

/** Foster homes, with the horses staying at each. */
export async function loadFosters() {
  const [{ sb, userId }, mine, rights] = await Promise.all([db(), mineOnly(), landRights()]);
  if (!userId) return null;
  const [fosters, horses] = await Promise.all([
    loadRows<Foster>(sb.from("safehaven_fosters").select(COLS.foster).or(mine).order("name").limit(LIST.fosters)),
    loadRows<{ id: string; horse_name: string | null; title: string; foster_id: string }>(sb.from("safehaven_cases").select("id,horse_name,title,foster_id").or(mine).eq("status", "open").not("foster_id", "is", null).limit(LIST.horses)),
  ]);
  return {
    fosters: fosters.rows.map((f) => ({ f, runs: rights.runs(f), staying: horses.rows.filter((h) => h.foster_id === f.id).map((h) => ({ id: h.id, name: h.horse_name || h.title })) })),
    failed: fosters.state === "error" || horses.state === "error",
  };
}
export type FosterRow = NonNullable<Awaited<ReturnType<typeof loadFosters>>>["fosters"][number];
