import type { ToolManifestRow } from "./tool-loader.ts";

/** The lookups and actions the loaded rows switch on. Which ones each row holds is edited in Admin > AI tools. */
export function scopedToolNames(rows: readonly ToolManifestRow[]): Set<string> {
  return new Set(rows.flatMap((row) => row.ai_tools ?? []));
}
