import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { CAP_EVENT_PICK, CAP_PICK_ROWS } from "../config/caps";
import type { TagOption } from "./social-data";
import type { RecentTag } from "../posts/recent-tags";

// SO-13: my most recent tags (how many: Admin setting social_recent_tags), newest first, for the post tag picker.
export async function recentTags(): Promise<RecentTag[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ tag_kind: "animal" | "profile" | "event"; tag_id: string; name: string | null }>(sb.rpc("my_recent_tags"));
  return r.rows.filter((x) => x.name).map((x) => ({ kind: x.tag_kind, id: x.tag_id, name: x.name ?? "" }));
}

// Horses, pages, events and farm teams the composer can tag or post to.
export async function tagOptions(userId: string): Promise<{ horses: TagOption[]; profiles: TagOption[]; events: TagOption[]; teams: TagOption[] }> {
  const sb = await supabaseServer();
  const [h, p, e, own, on] = await Promise.all([
    loadRows<{ id: string; name: string; barn_name: string | null }>(sb.from("animals").select("id,name,barn_name").eq("owner_id", userId).order("name").limit(200)),
    loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").eq("is_minor", false).order("name").limit(200)),
    loadRows<{ id: string; name: string }>(sb.from("events").select("id,name").order("starts_on", { ascending: false }).limit(CAP_EVENT_PICK)),
    loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").eq("owner_id", userId).in("kind", ["farm", "business", "organization", "producer"]).order("name").limit(CAP_PICK_ROWS)),
    loadRows<{ profile_id: string; profiles: { name: string } | null }>(sb.from("org_members").select("profile_id,profiles(name)").eq("user_id", userId).eq("status", "active").limit(CAP_PICK_ROWS)),
  ]);
  const teams = new Map<string, string>();
  for (const x of own.rows) teams.set(x.id, x.name);
  for (const x of on.rows) if (x.profiles?.name) teams.set(x.profile_id, x.profiles.name);
  return {
    horses: h.rows.map((x) => ({ id: x.id, name: x.barn_name && x.barn_name !== x.name ? `${x.name} (${x.barn_name})` : x.name })),
    profiles: p.rows.map((x) => ({ id: x.id, name: x.name })),
    events: e.rows.map((x) => ({ id: x.id, name: x.name })),
    teams: [...teams].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
