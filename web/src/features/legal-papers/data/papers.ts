import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { SHOWN } from "../config/limits";
import { LEGAL_PAPER_COLUMNS, type LegalPaper } from "../domain/paper";

/** One paper, or every paper the member is on, newest first. Row rules say who may read them. */
export async function papers(only?: string): Promise<Loaded<LegalPaper>> {
  const { sb, userId } = await db();
  if (!userId) return { state: "ok", rows: [] };
  const all = sb.from("dealpapers").select(LEGAL_PAPER_COLUMNS);
  return loadRows<LegalPaper>((only ? all.eq("id", only) : all.or(`owner_id.eq.${userId},counterparty_id.eq.${userId}`)).order("created_at", { ascending: false }).limit(SHOWN));
}
