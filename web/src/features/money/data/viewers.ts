import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { ViewerRole } from "../domain/viewer-roles";

export type Viewer = { id: string; role: ViewerRole; label: string; accepted: boolean; codeEndsOn: string | null };
type Row = { id: string; role: ViewerRole; label: string; accepted_at: string | null; code_ends_at: string | null };

/** Who can look at one set of books, and codes nobody has used yet. A code that ran out is left out. */
export async function bookViewers(book: Book): Promise<Loaded<Viewer>> {
  const { sb } = await db();
  const q = sb.from("money_viewers").select("id,role,label,accepted_at,code_ends_at").is("ended_at", null);
  const r = await loadRows<Row>((book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("created_by", book.ownerId)).order("created_at", { ascending: false }));
  const now = Date.now();
  return { state: r.state, rows: r.rows.filter((v) => v.accepted_at !== null || (v.code_ends_at !== null && Date.parse(v.code_ends_at) > now))
    .map((v) => ({ id: v.id, role: v.role, label: v.label, accepted: v.accepted_at !== null, codeEndsOn: v.code_ends_at?.slice(0, "2026-01-01".length) ?? null })) };
}
