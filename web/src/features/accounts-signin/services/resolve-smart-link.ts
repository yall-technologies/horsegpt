import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type SmartLink = {
  inviterYallsId: string | null;
  targetEntityUuid: string | null;
  intent: string | null;
  campaignTag: string | null;
  status: string;
};

const TOKEN_MAX = 80;

/** Shared Smart Link resolver for /claim/[token] and /join/@username. */
export async function resolveSmartLink(token: string): Promise<SmartLink> {
  const safe = decodeURIComponent(token).trim().slice(0, TOKEN_MAX);
  if (!safe) return { inviterYallsId: null, targetEntityUuid: null, intent: null, campaignTag: null, status: "unknown" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("resolve_smart_link", { p_token: safe });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return { inviterYallsId: null, targetEntityUuid: null, intent: null, campaignTag: null, status: "unknown" };
  return {
    inviterYallsId: row.inviter_yalls_id ?? null,
    targetEntityUuid: row.target_entity_uuid ?? null,
    intent: row.intent ?? null,
    campaignTag: row.campaign_tag ?? null,
    status: String(row.status ?? "unknown"),
  };
}
