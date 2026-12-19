import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { Person } from "../domain/messages-data-shared";

// One person to write to, from a member number, a profile page (its owner) or a user id.
export async function findRecipient(by: { memberNo?: string; profileSlug?: string; userId?: string }): Promise<Person | null> {
  const sb = await supabaseServer();
  try {
    let userId = by.userId ?? null;
    let context: string | null = null;
    if (!userId && by.memberNo && /^\d{1,12}$/.test(by.memberNo)) {
      const { data } = await sb.rpc("member_lookup", { p_member_no: Number(by.memberNo) });
      userId = (data as string | null) ?? null;
    }
    if (!userId && by.profileSlug) {
      const { data } = await sb.from("profiles").select("owner_id,name").eq("slug", by.profileSlug).maybeSingle();
      userId = (data?.owner_id as string | undefined) ?? null;
      context = data?.name ? `Owner of ${data.name}` : null;
    }
    if (!userId) return null;
    const [card, rel] = await Promise.all([
      loadRows<{ user_id: string; display_name: string; member_no: number | string }>(sb.rpc("member_card", { p_user: userId })),
      loadRows<{ follows_me: boolean; can_message: string }>(sb.rpc("social_relation", { p_user: userId })),
    ]);
    const c = card.rows[0];
    if (!c) return null;
    const r = rel.rows[0];
    return { user_id: userId, display_name: c.display_name, context, follows_me: r?.follows_me ?? false, can_message: r?.can_message ?? "ok" };
  } catch {
    return null;
  }
}
