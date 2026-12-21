import { GRAPH_AI_TOOLS } from "../../../core/ai/tool-registry.ts";
import { TOOL_LOADER_APP_MAX } from "./lane5-limits.ts";
import { HOT_PATH_KEYS } from "./hot-paths.ts";

export type ToolManifestRow = { tool_key: string; app_id: string; enabled: boolean; risk_tier: string };

const PAGE_APPS: readonly (readonly [string, string])[] = [
  ["/horses", "my-horses"],
  ["/ride", "my-horses"],
  ["/goals", "my-horses"],
  ["/stock", "my-horses"],
  ["/barn", "horse-health"],
  ["/health", "horse-health"],
  ["/reminders", "today-reminders"],
  ["/calendar", "today-reminders"],
  ["/money", "money"],
  ["/market", "money"],
  ["/events", "events-entries"],
  ["/programs", "events-entries"],
  ["/rules", "knowledge-vaults"],
];

const APP_HINTS: Record<string, readonly string[]> = {
  "events-entries": [
    "show", "entry", "enter", "draw", "order", "barrel", "race", "bash",
    "1d", "2d", "3d", "4d", "5d", "volunteer", "shift", "nominat", "futurit",
    "pattern", "nrha", "pole", "event", "rodeo",
  ],
  "my-horses": [
    "horse", "stable", "status", "gelding", "mare", "stallion", "color",
    "ride", "goal", "plan", "stock", "steer", "cattle", "roping",
  ],
  "horse-health": ["care", "feed", "coggins", "vet", "farrier", "trim", "temp", "vital", "pulse", "barn", "health"],
  "today-reminders": ["remind", "today", "daysheet", "calendar", "move", "done"],
  money: ["expense", "split", "money", "bill", "spent", "market", "listing", "ad", "sold", "saddle", "pad"],
  "invites-affiliates": ["invite", "share"],
  "knowledge-vaults": ["rule", "rulebook", "notebook", "pattern", "nrha"],
  "chat-ai": ["search", "graph", "open"],
};

function pageApp(page?: string): string | null {
  if (!page) return null;
  const hit = PAGE_APPS.find(([prefix]) => page === prefix || page.startsWith(`${prefix}/`));
  return hit ? hit[1] : null;
}

export function pickApps(utterance: string, maxApps = TOOL_LOADER_APP_MAX, page?: string): string[] {
  const text = utterance.toLowerCase();
  const fromPage = pageApp(page);
  const hits = Object.entries(APP_HINTS)
    .filter(([, words]) => words.some((w) => text.includes(w)))
    .map(([app]) => app);
  const ordered = fromPage ? [fromPage, ...hits.filter((a) => a !== fromPage)] : hits;
  const picked = ordered.slice(0, maxApps);
  return picked.length ? picked : ["chat-ai"];
}

export function loadAppTools(apps: readonly string[], registry: readonly ToolManifestRow[]): ToolManifestRow[] {
  const allow = new Set(apps);
  return registry.filter((row) => row.enabled && allow.has(row.app_id));
}

export function twoStepLoad(
  utterance: string,
  registry: readonly ToolManifestRow[],
  maxApps = TOOL_LOADER_APP_MAX,
  page?: string,
) {
  const apps = pickApps(utterance, maxApps, page);
  const tools = loadAppTools(apps, registry);
  return { step: maxApps, apps, tools, graph: GRAPH_AI_TOOLS, hotPaths: HOT_PATH_KEYS };
}

export function toolIsLive(registry: readonly ToolManifestRow[], key: string): boolean {
  return registry.some((row) => row.tool_key === key && row.enabled);
}
