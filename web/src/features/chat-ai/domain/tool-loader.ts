import { GRAPH_AI_TOOLS } from "../../../core/ai/tool-registry.ts";
import { TOOL_LOADER_APP_MAX } from "./lane5-limits.ts";
import { HOT_PATH_KEYS } from "./hot-paths.ts";

export type ToolManifestRow = { tool_key: string; app_id: string; enabled: boolean; risk_tier: string };

const APP_HINTS: Record<string, readonly string[]> = {
  "my-horses": ["horse", "stable", "status"],
  "horse-health": ["care", "feed", "coggins", "vet"],
  "today-reminders": ["remind", "today", "daysheet"],
  money: ["expense", "split", "money", "bill"],
  "events-entries": ["show", "entry", "enter"],
  "invites-affiliates": ["invite", "share"],
  "chat-ai": ["search", "graph", "open"],
  "knowledge-vaults": ["rule", "rulebook", "notebook"],
};

export function pickApps(utterance: string, maxApps = TOOL_LOADER_APP_MAX): string[] {
  const text = utterance.toLowerCase();
  const hits = Object.entries(APP_HINTS)
    .filter(([, words]) => words.some((w) => text.includes(w)))
    .map(([app]) => app);
  const picked = hits.slice(0, maxApps);
  return picked.length ? picked : ["chat-ai"];
}

export function loadAppTools(apps: readonly string[], registry: readonly ToolManifestRow[]): ToolManifestRow[] {
  const allow = new Set(apps);
  return registry.filter((row) => row.enabled && allow.has(row.app_id));
}

export function twoStepLoad(utterance: string, registry: readonly ToolManifestRow[], maxApps = TOOL_LOADER_APP_MAX) {
  const apps = pickApps(utterance, maxApps);
  const tools = loadAppTools(apps, registry);
  return { step: maxApps, apps, tools, graph: GRAPH_AI_TOOLS, hotPaths: HOT_PATH_KEYS };
}

export function toolIsLive(registry: readonly ToolManifestRow[], key: string): boolean {
  return registry.some((row) => row.tool_key === key && row.enabled);
}
