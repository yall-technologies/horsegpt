import "server-only";
import { matchHotPath } from "../domain/hot-paths";
import { twoStepLoad, type ToolManifestRow } from "../domain/tool-loader";
import { decideTier, type RiskTier } from "../domain/tool-tiers";
import { runSpecialists, visibleSpecialists, type SpecialistRow } from "../domain/specialists";
import { HOT_PATH_BUDGET_MS } from "../domain/lane5-limits";
import type { Sb } from "../domain/tool-ctx";

export type CenterHit = {
  href: string;
  key: string;
  confirm: boolean;
  apps: string[];
  specialists: string[];
};

export async function runCenterRouter(sb: Sb, message: string, userId: string): Promise<CenterHit | null> {
  const started = Date.now();
  const [{ data: tools }, { data: specs }] = await Promise.all([
    sb.from("ai_tool_registry").select("tool_key, app_id, enabled, risk_tier"),
    sb.from("ai_specialists").select("slug, label, system_prompt, model_route, allowed_tool_keys, max_hops, enabled, owner_only, host"),
  ]);
  const registry = (tools ?? []) as ToolManifestRow[];
  const loaded = twoStepLoad(message, registry);
  const liveSpecs = visibleSpecialists((specs ?? []) as SpecialistRow[], "horsegpt.com", false);
  const specialists = await runSpecialists(liveSpecs, async (row) => row.slug);
  const hot = matchHotPath(message);
  if (!hot || Date.now() - started > HOT_PATH_BUDGET_MS) return null;
  const row = registry.find((t) => t.tool_key === hot.key);
  const tier = (row?.risk_tier ?? "navigate") as RiskTier;
  const decision = decideTier(tier, row?.enabled !== false, false);
  if (decision.run === "off") return null;
  if (decision.run === "log_undo") {
    await sb.from("agent_action_undo").insert({
      user_id: userId,
      tool_key: hot.key,
      before_json: { href: null },
      after_json: { href: hot.result.href },
      status: "done",
    });
  }
  return {
    href: hot.result.href,
    key: hot.key,
    confirm: decision.run === "confirm",
    apps: loaded.apps,
    specialists,
  };
}
