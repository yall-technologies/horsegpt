import "server-only";
import { db } from "@core/data/db";

/** A private page keeps its website closed to visitors. */
export async function pageIsPrivate(page: string): Promise<boolean> {
  const { sb } = await db();
  const { data } = await sb.from("profiles").select("visibility").eq("id", page).maybeSingle();
  return (data as { visibility: string } | null)?.visibility === "private";
}
