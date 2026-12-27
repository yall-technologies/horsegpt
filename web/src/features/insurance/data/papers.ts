import "server-only";
import { ISO_DATE_CHARS } from "@core/config/units";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { SHOWN } from "../config/cover-limits";

export type Paper = { id: string; title: string; day: string | null; path: string };
type Row = { id: string; title: string | null; file_name: string | null; report_date: string | null; created_at: string; file_path: string };

/** The member's own papers and photos in Uploads, newest first. also: one that must be there even when it is older. */
export async function myPapers(also?: string | null): Promise<Paper[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const own = () => sb.from("uploads").select("id,title,file_name,report_date,created_at,file_path").eq("owner_id", userId).neq("status", "undone");
  const r = await loadRows<Row>(own().order("created_at", { ascending: false }).limit(SHOWN.papers));
  const old = also && !r.rows.some((u) => u.id === also) ? await loadRows<Row>(own().eq("id", also)) : null;
  return [...r.rows, ...(old?.rows ?? [])].map((u) => ({ id: u.id, title: u.title?.trim() || u.file_name || "Paper", day: u.report_date ?? u.created_at.slice(0, ISO_DATE_CHARS), path: u.file_path }));
}
