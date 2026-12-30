import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { PAPER_COLUMNS, type Paper } from "../domain/paper-words";

const SHOWN = 100;

/** One paper, or the member's own papers, newest first. Row rules say who may read them. */
export async function readPapers(paper: string | null = null): Promise<Loaded<Paper>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const q = sb.from("dealpapers").select(PAPER_COLUMNS);
  const { data, error } = await (paper ? q.eq("id", paper) : q.or(`owner_id.eq.${userId},counterparty_id.eq.${userId}`))
    .order("created_at", { ascending: false }).limit(SHOWN);
  return loaded((data ?? []) as Paper[], error, "dealpapers");
}
