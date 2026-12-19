import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

// The new-chat safety card for a 1:1 chat (horsegpt.dm_new_chat_card: information only), my location notice choice,
// whether this member's time is tracked (linked parent), and, for a linked parent, a teen's insights.
export type SafetyCard = { joinedMonth: string | null; mutuals: number; groups: number; followsMe: boolean; iFollow: boolean; maybeAbroad: boolean };
export type Insights = { days: number; time: { day: string; kind: "chats" | "groups" | "calls"; minutes: number }[];
  new_contacts: { user_id: string; name: string; first_at: string; joined_month: string | null; mutual_follows: number;
    groups_in_common: number; follows_teen: boolean; teen_follows: boolean }[] };

export async function safetyReads(what: { card?: string; notice?: boolean; teen?: string; time?: boolean }) {
  const sb = await supabaseServer();
  const [c, n, i, w] = await Promise.all([
    what.card ? loadRows<{ joined_month: string | null; mutual_follows: number; groups_in_common: number; follows_me: boolean; i_follow: boolean; maybe_abroad: boolean }>(
      sb.rpc("dm_new_chat_card", { p_thread: what.card })) : null,
    what.notice ? sb.rpc("dm_location_notice_on") : null,
    what.teen ? sb.rpc("guardian_teen_insights", { p_teen: what.teen }) : null,
    what.time ? sb.rpc("dm_time_wanted") : null,
  ]);
  const r = c?.rows[0];
  return {
    card: r ? ({ joinedMonth: r.joined_month, mutuals: r.mutual_follows, groups: r.groups_in_common, followsMe: r.follows_me, iFollow: r.i_follow, maybeAbroad: r.maybe_abroad } satisfies SafetyCard) : null,
    noticeOn: n ? Boolean(n.data) : null,
    insights: i && !i.error ? (i.data as Insights | null) : null,
    notParent: Boolean(i?.error),
    timeWanted: Boolean(w?.data),
  };
}
