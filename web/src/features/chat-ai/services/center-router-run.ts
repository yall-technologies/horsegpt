import "server-only";
import { matchHotPath } from "../domain/hot-paths";
import { twoStepLoad, type ToolManifestRow } from "../domain/tool-loader";
import { decideTier, type RiskTier } from "../domain/tool-tiers";
import { runSpecialists, specialistSeedOk, visibleSpecialists, type SpecialistRow } from "../domain/specialists";
import { APP_TOOL_COUNT, HOT_PATH_BUDGET_MS, HOT_PATH_COUNT } from "../domain/lane5-limits";
import { bl12Allows, stopAiDegrades } from "../domain/bl12-isolation";
import { proofKillSwitch, proofNavigateHorse, proofSafeWriteTier, proofTier1Undo, proofTier2Blocks } from "../domain/safety-proof";
import type { Sb } from "../domain/tool-ctx";

export type SpecialistOut = { slug: string; label: string; prompt: string; tools: string[] };
export type CenterHit = {
  href: string;
  key: string;
  confirm: boolean;
  hot: boolean;
  undoId: string | null;
  apps: string[];
  tools: ToolManifestRow[];
  specialists: SpecialistOut[];
};

export async function runCenterRouter(
  sb: Sb, message: string, userId: string, isAdmin: boolean, confirmed: boolean,
): Promise<CenterHit> {
  const started = Date.now();
  const aiOn = stopAiDegrades(false).ai;
  const graphOk = bl12Allows("animals", isAdmin);
  const [{ data: tools }, { data: specs }] = await Promise.all([
    sb.from("ai_tool_registry").select("tool_key, app_id, enabled, risk_tier"),
    sb.from("ai_specialists").select("slug, label, system_prompt, model_route, allowed_tool_keys, max_hops, enabled, owner_only, host"),
  ]);
  const registry = (tools ?? []) as ToolManifestRow[];
  const loaded = twoStepLoad(message, registry);
  const rows = (specs ?? []) as SpecialistRow[];
  const seeded = specialistSeedOk(rows);
  const host = isAdmin ? "admin.horsegpt.com" : "horsegpt.com";
  const liveSpecs = visibleSpecialists(rows, host, isAdmin);
  const specialists = await runSpecialists(liveSpecs, async (row) => ({
    slug: row.slug, label: row.label, prompt: row.system_prompt, tools: row.allowed_tool_keys ?? [],
  }));
  const empty: CenterHit = {
    href: "", key: "", confirm: false, hot: false, undoId: null,
    apps: loaded.apps, tools: loaded.tools, specialists,
  };
  if (!aiOn || !graphOk || !seeded) return empty;
  if (!proofSafeWriteTier() || !proofTier1Undo() || proofTier2Blocks(confirmed).run === "off") return empty;
  if (!proofKillSwitch(registry, "open_screen") && registry.length > 0) return empty;
  if (matchHotPath("open this horse status", userId) && !proofNavigateHorse(userId)) return empty;
  const hot = matchHotPath(message);
  if (!hot || Date.now() - started > HOT_PATH_BUDGET_MS) return empty;
  if (loaded.tools.length > APP_TOOL_COUNT || loaded.hotPaths.length !== HOT_PATH_COUNT) return empty;
  const row = registry.find((t) => t.tool_key === hot.key);
  const tier = (row?.risk_tier ?? "navigate") as RiskTier;
  const decision = decideTier(tier, row?.enabled !== false, confirmed);
  if (decision.run === "off") return empty;
  let undoId: string | null = null;
  if (decision.run === "log_undo") {
    const { data } = await sb.from("agent_action_undo").insert({
      user_id: userId,
      tool_key: hot.key,
      before_json: { href: null, note: null },
      after_json: { href: hot.result.href, note: message },
      status: "done",
    }).select("id").maybeSingle();
    undoId = (data as { id?: string } | null)?.id ?? null;
  }
  return {
    href: hot.result.href, key: hot.key, confirm: decision.run === "confirm", hot: true, undoId,
    apps: loaded.apps, tools: loaded.tools, specialists,
  };
}
