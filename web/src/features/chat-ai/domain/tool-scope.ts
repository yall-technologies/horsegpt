import type { ToolManifestRow } from "./tool-loader.ts";

/** The lookups and actions the loaded rows switch on. Which ones each row holds is edited in Admin > AI tools. */
export function scopedToolNames(rows: readonly ToolManifestRow[]): Set<string> {
  return new Set(rows.flatMap((row) => row.ai_tools ?? []));
}

/** The allowed tools, those every question gets first. The list then starts the same way each time, so the AI's provider can reuse it. */
export function steadyTools<T>(built: Record<string, T>, allowed: ReadonlySet<string>, rows: readonly ToolManifestRow[]): Record<string, T> {
  const always = scopedToolNames(rows.filter((row) => row.always_on));
  const names = Object.keys(built).filter((name) => allowed.has(name));
  return Object.fromEntries([...names.filter((n) => always.has(n)), ...names.filter((n) => !always.has(n))].map((n) => [n, built[n] as T]));
}

/** Lookups and actions the instructions leave out: what only switched-off rows hold, and what starts off and no switched-on
 *  row holds. So a list that couldn't be read never makes the AI offer something it has no tool for. */
export function switchedOffNames(registry: readonly ToolManifestRow[], startsOff: readonly string[] = []): Set<string> {
  const on = scopedToolNames(registry.filter((row) => row.enabled));
  return new Set([...scopedToolNames(registry.filter((row) => !row.enabled)), ...startsOff].filter((name) => !on.has(name)));
}
