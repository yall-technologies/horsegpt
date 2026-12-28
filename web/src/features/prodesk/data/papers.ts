import "server-only";
import { db } from "@core/data/db";
import { loadAll } from "@core/data/safe";
import type { Paper } from "../domain/types";

/** Papers issued, the ones running out first. */
export async function proPapers(page: string) {
  const { sb } = await db();
  return loadAll<Paper>((from, to) => sb.from("pro_papers").select("id,pro_horse_id,visit_id,kind,number,lab,result,issued_on,expires_on").eq("page_id", page).order("expires_on", { ascending: true, nullsFirst: false }).order("issued_on", { ascending: false }).order("id").range(from, to));
}
