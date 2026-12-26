import type { ToolManifestRow } from "./tool-loader.ts";

/** The lookups and actions the loaded rows switch on. Which ones each row holds is edited in Admin > AI tools. */
export function scopedToolNames(rows: readonly ToolManifestRow[]): Set<string> {
  return new Set(rows.flatMap((row) => row.ai_tools ?? []));
}

/** Lookups and actions that only switched-off rows hold, so the instructions never offer what Admin turned off. */
export function switchedOffNames(registry: readonly ToolManifestRow[]): Set<string> {
  const on = scopedToolNames(registry.filter((row) => row.enabled));
  return new Set([...scopedToolNames(registry.filter((row) => !row.enabled))].filter((name) => !on.has(name)));
}
