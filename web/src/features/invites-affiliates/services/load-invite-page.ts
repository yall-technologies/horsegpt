import "server-only";
import { siteUrl } from "@core/email/send";
import { supabaseServer, getMe } from "@core/supabase/server";
import { memberHandles } from "@/lib/data/handles";
import { getSwitches } from "@core/switches/get-switches";
import type { ChainLink, InviteCounts, InviteRow } from "../domain/types";

const NO_COUNTS: InviteCounts = { made: 0, sent: 0, opened: 0, joined: 0 };

/** Everything the "Invite someone" page shows: my invites, their counts, and who invited whom up to me. */
export async function loadInvitePage() {
  const [me, sb, switches] = await Promise.all([getMe(), supabaseServer(), getSwitches()]);
  const [inv, cnt, chain, newer] = await Promise.all([sb.rpc("my_invites"), sb.rpc("my_invite_counts"), sb.rpc("invite_chain"), sb.rpc("my_replaced_invites")]);
  const { data: account } = await sb.from("accounts").select("username").eq("user_id", me?.userId ?? "").maybeSingle();
  const username = (account as { username?: string | null } | null)?.username;
  const joinPath = username ? `/join/@${username}` : null;
  const replaced = new Set((newer.data ?? []) as string[]);
  const upRaw = ((chain.data ?? []) as ChainLink[]).filter((l) => l.depth > 0).sort((a, b) => b.depth - a.depth);
  const handles = await memberHandles(upRaw.map((l) => l.user_id));
  return {
    phoneOn: switches.phoneSignIn,
    isAdmin: Boolean(me?.isAdmin),
    joinLink: joinPath ? { path: joinPath, url: `${await siteUrl()}${joinPath}` } : null,
    invites: ((inv.data ?? []) as InviteRow[]).map((i) => ({ ...i, replaced: replaced.has(i.id) })),
    invitesFailed: Boolean(inv.error),
    counts: ((cnt.data ?? []) as InviteCounts[])[0] ?? NO_COUNTS,
    chain: upRaw.map((l) => ({ ...l, handle: handles.get(l.user_id) ?? null })),
    chainFailed: Boolean(chain.error),
  };
}
