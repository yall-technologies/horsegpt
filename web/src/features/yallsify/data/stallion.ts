import "server-only";
import { db } from "@core/data/db";

/** Whether a website was made for one stallion, so members can ask about that horse. */
export async function hasStallion(site: string): Promise<boolean> {
  const { sb } = await db();
  const { data } = await sb.from("yallsify_sites").select("stallion_uuid").eq("id", site).maybeSingle();
  return Boolean((data as { stallion_uuid: string | null } | null)?.stallion_uuid);
}
