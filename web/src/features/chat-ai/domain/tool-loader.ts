import { plainWords } from "../../../core/ai/plain-words.ts";
import { GRAPH_AI_TOOLS } from "../../../core/ai/tool-registry.ts";
import { TOOL_LOADER_APP_MAX } from "./lane5-limits.ts";
import { HOT_PATH_KEYS } from "./hot-paths.ts";

// One row of horsegpt.ai_tool_registry. The words, pages, tool lists and "every question" switch are data that Admin
// edits (Admin > AI tools), so nothing here names an app, a word or a tool.
export type ToolManifestRow = {
  tool_key: string; app_id: string; enabled: boolean; risk_tier: string;
  always_on?: boolean; ai_tools?: readonly string[]; words?: readonly string[]; pages?: readonly string[];
};

const FALLBACK_APP = "chat-ai";
/** A row with these words also loads when the member names one of their own horses, whatever else they said. */
export const OWN_HORSE_WORDS = "my horse";

const onPage = (row: ToolManifestRow, page?: string) =>
  Boolean(page) && (row.pages ?? []).some((prefix) => page === prefix || page?.startsWith(`${prefix}/`));

/** The apps a question is about: the page it was asked on first, then the apps with the most matching words. A question that
 *  names one of the member's horses also gets the apps for their own horses, on top of the most that are picked by words. */
export function pickApps(utterance: string, registry: readonly ToolManifestRow[], maxApps = TOOL_LOADER_APP_MAX, page?: string, ownHorse = false): string[] {
  const text = plainWords(utterance);
  const score = new Map<string, number>();
  for (const row of registry) {
    const hits = (row.words ?? []).map((w) => plainWords(w).trimEnd()).filter((w) => w && text.includes(w)).length + (onPage(row, page) ? Infinity : 0);
    if (hits > 0) score.set(row.app_id, (score.get(row.app_id) ?? 0) + hits);
  }
  const picked = [...score].sort((x, y) => (y[1] === x[1] ? x[0].localeCompare(y[0]) : y[1] - x[1])).slice(0, maxApps).map(([app]) => app);
  const own = ownHorse ? registry.filter((row) => (row.words ?? []).includes(OWN_HORSE_WORDS)).map((row) => row.app_id) : [];
  const apps = [...new Set([...picked, ...own])];
  return apps.length ? apps : [FALLBACK_APP];
}

export function loadAppTools(apps: readonly string[], registry: readonly ToolManifestRow[]): ToolManifestRow[] {
  const allow = new Set(apps);
  return registry.filter((row) => row.enabled && (row.always_on || allow.has(row.app_id)));
}

export function twoStepLoad(
  utterance: string,
  registry: readonly ToolManifestRow[],
  maxApps = TOOL_LOADER_APP_MAX,
  page?: string,
  ownHorse = false,
) {
  const apps = pickApps(utterance, registry.filter((row) => row.enabled), maxApps, page, ownHorse); // a row that is off doesn't compete
  const tools = loadAppTools(apps, registry);
  return { step: maxApps, apps, tools, graph: GRAPH_AI_TOOLS, hotPaths: HOT_PATH_KEYS };
}

export function toolIsLive(registry: readonly ToolManifestRow[], key: string): boolean {
  return registry.some((row) => row.tool_key === key && row.enabled);
}
