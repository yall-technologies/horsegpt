import "server-only";
import { listHorses } from "@/lib/data/care";
import { supabaseService } from "@core/supabase/service";
import { getSwitches } from "@core/switches/get-switches";
import { liveText } from "@core/policy/live";
import { matchHotPath } from "../domain/hot-paths";
import { STARTS_OFF } from "../config/agent-actions";
import { switchedOffNames } from "../domain/tool-scope";
import { toolIsLive, twoStepLoad, type ToolManifestRow } from "../domain/tool-loader";
import { ownHorseNamed } from "../domain/own-horse-named";
import { decideTier, type RiskTier } from "../domain/tool-tiers";
import { runSpecialists, specialistSeedOk, specialistsFor, visibleSpecialists, type SpecialistRow } from "../domain/specialists";
import {
  APP_TOOL_COUNT,
  HOT_PATH_BUDGET_MS,
  HOT_PATH_COUNT,
  SPECIALIST_PARALLEL_MAX,
  TOOL_LOADER_APP_MAX,
} from "../domain/lane5-limits";
import { bl12Allows, stopAiDegrades } from "../domain/bl12-isolation";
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
  off: Set<string>;
  specialists: SpecialistOut[];
  registryCount: number;
  budgetMs: number;
};

type RuntimeRow = { key: string; value_int: number | null };

function settingInt(rows: readonly RuntimeRow[], key: string, fallback: number): number {
  const hit = rows.find((r) => r.key === key);
  return typeof hit?.value_int === "number" && hit.value_int > 0 ? hit.value_int : fallback;
}

async function questionWords() {
  const [questionStarts, orderStarts, orderWords, hellos] = await Promise.all([
    liveText("chat_question_starts"), liveText("chat_order_starts"), liveText("chat_order_words"), liveText("chat_hello_words"),
  ]);
  return { questionStarts, orderStarts, orderWords, hellos };
}

export async function runCenterRouter(
  sb: Sb,
  message: string,
  userId: string,
  isAdmin: boolean,
  confirmed: boolean,
  requestHost = "",
  isApiKey = false,
  page = "",
): Promise<CenterHit> {
  void userId;
  const started = Date.now();
  const [switches, { data: tools, error: toolsError }, { data: specs }, { data: runtime }, own, words] = await Promise.all([
    getSwitches(),
    sb.from("ai_tool_registry").select("tool_key, app_id, enabled, risk_tier, always_on, ai_tools, words, pages"),
    (supabaseService() ?? sb).from("ai_specialists").select("slug, label, system_prompt, model_route, allowed_tool_keys, max_hops, enabled, owner_only, host"),
    sb.from("ai_runtime_settings").select("key, value_int"),
    isApiKey ? [] : listHorses().then(({ rows }) => rows, () => []), // when they can't be read, the words still pick
    questionWords(),
  ]);
  if (toolsError) console.error("ai tools read", toolsError.message);
  const runtimeRows = (runtime ?? []) as RuntimeRow[];
  const hotBudgetMs = settingInt(runtimeRows, "hot_path_budget_ms", HOT_PATH_BUDGET_MS);
  const parallelMax = settingInt(runtimeRows, "specialist_parallel_max", SPECIALIST_PARALLEL_MAX);
  const appMax = settingInt(runtimeRows, "tool_loader_app_max", TOOL_LOADER_APP_MAX);
  const aiOn = stopAiDegrades(switches.stopAi).ai;
  const graphOk = bl12Allows("animals", false);
  const registry = (tools ?? []) as ToolManifestRow[];
  const loaded = twoStepLoad(message, registry, appMax, page, ownHorseNamed(message, own.flatMap((h) => [h.name, h.barnName])));
  const off = switchedOffNames(registry, STARTS_OFF);
  const rows = specialistsFor((specs ?? []) as SpecialistRow[], isAdmin || isApiKey);
  const seeded = specialistSeedOk(rows);
  const host = ((requestHost.split(",")[0] ?? "").split(":")[0] ?? "").trim().toLowerCase();
  const liveSpecs = visibleSpecialists(rows, host, isAdmin);
  const specialists = await runSpecialists(liveSpecs, async (row) => ({
    slug: row.slug, label: row.label, prompt: row.system_prompt, tools: row.allowed_tool_keys ?? [],
  }), parallelMax);
  const empty: CenterHit = {
    href: "", key: "", confirm: false, hot: false, undoId: null,
    apps: loaded.apps, tools: loaded.tools, off, specialists,
    registryCount: registry.length, budgetMs: hotBudgetMs,
  };
  if (!aiOn || !graphOk || !seeded) return empty;
  const hot = matchHotPath(message, undefined, hotBudgetMs, words);
  if (!hot || Date.now() - started > hotBudgetMs) return empty;
  if (loaded.tools.length > APP_TOOL_COUNT || loaded.hotPaths.length !== HOT_PATH_COUNT) return empty;
  const row = registry.find((t) => t.tool_key === hot.key);
  const tier = (row?.risk_tier ?? "navigate") as RiskTier;
  const decision = decideTier(tier, toolIsLive(registry, hot.key), confirmed);
  if (decision.run === "off") return empty;
  const undoId: string | null = null;
  return {
    href: hot.result.href, key: hot.key, confirm: decision.run === "confirm", hot: true, undoId,
    apps: loaded.apps, tools: loaded.tools, off, specialists,
    registryCount: registry.length, budgetMs: hotBudgetMs,
  };
}
