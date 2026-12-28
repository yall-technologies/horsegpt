import "server-only";
import { db } from "@core/data/db";
import { loadAll } from "@core/data/safe";

export type Lead = { id: string; site_id: string; name: string; phone: string | null; email: string | null; message: string; about: string | null; may_contact: boolean; status: "new" | "kept" | "junk"; created_at: string };
const COLUMNS = "id,site_id,name,phone,email,message,about,may_contact,status,created_at";

/** Messages for one page, newest first; for one of its websites when asked. */
export async function siteLeads(page: string, site?: string) {
  const { sb } = await db();
  const all = () => { const q = sb.from("site_leads").select(COLUMNS).eq("page_id", page); return site ? q.eq("site_id", site) : q; };
  return loadAll<Lead>((from, to) => all().order("created_at", { ascending: false }).order("id").range(from, to));
}
