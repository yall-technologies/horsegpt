import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { SPINE_RPCS, SPINE_TABLES } from "../domain/spine-names";

const BARE_50 = 50;

export function spineCatalog() {
  return { tables: SPINE_TABLES, rpcs: SPINE_RPCS };
}

export type DefRow = {
  key: string; app_id: string; category: string; value_type: string; label: string; help_text: string; risk_level: string;
};

export async function listSettingDefinitions() {
  const sb = await supabaseServer();
  return loadRows<DefRow>(sb.from("setting_definitions").select("key, app_id, category, value_type, label, help_text, risk_level").order("category"));
}

export async function listClaimQueue() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; match_kind: string; score: number; status: string }>(
    sb.from("claim_match_queue").select("id, match_kind, score, status").order("created_at", { ascending: false }).limit(BARE_50),
  );
}

export async function listWebhookDead() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; provider: string; event_id: string; status: string; attempts: number }>(
    sb.from("webhook_events").select("id, provider, event_id, status, attempts").in("status", ["failed", "dead"]).limit(BARE_50),
  );
}

export async function listRoles() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; slug: string; label: string; layer: string }>(
    sb.from("roles").select("id, slug, label, layer").order("slug"),
  );
}
