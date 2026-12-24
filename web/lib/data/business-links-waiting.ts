import "server-only";
import { LINK_ROLE_CLAIM, isLinkRole } from "@/lib/directory-core";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { NeedsItem } from "./page-people";
import { memberCards, pageNames } from "./page-people-shared";

type LinkRow = { id: string; profile_id: string; user_id: string; role: string };
const MOST = 100;

// Members who linked themselves to a business page I own, waiting for my yes.
export async function businessLinksWaiting(owned: ReadonlyMap<string, string>): Promise<Loaded<NeedsItem>> {
  if (!owned.size) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const links = await loadRows<LinkRow>(
    sb.from("business_links").select("id,profile_id,user_id,role").eq("status", "pending").in("profile_id", [...owned.keys()]).order("created_at").limit(MOST));
  const [people, pages] = await Promise.all([memberCards(links.rows.map((l) => l.user_id)), pageNames(links.rows.map((l) => l.profile_id))]);
  const rows = links.rows.map((l): NeedsItem => ({
    id: `blink:${l.id}`, kind: "business_link", page_kind: "profile", page_ref: pages.get(l.profile_id)?.slug ?? l.profile_id, page_name: owned.get(l.profile_id) ?? "your page",
    from_name: people.get(l.user_id)?.name ?? "A member", subject_name: null, for_name: null, role: null, access: null, share_pct: null, answer_by: null,
    message: isLinkRole(l.role) ? LINK_ROLE_CLAIM[l.role] : LINK_ROLE_CLAIM.other,
  }));
  return { rows, state: links.state };
}
