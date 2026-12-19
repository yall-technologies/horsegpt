import type { SettingRow } from "./setting-row";

/** Settings grouped by their category, groups and rows in a steady order. */
export function groupSettings(rows: SettingRow[]): [string, SettingRow[]][] {
  const groups = new Map<string, SettingRow[]>();
  for (const r of rows) groups.set(r.category, [...(groups.get(r.category) ?? []), r]);
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([c, list]) => [c, list.sort((x, y) => (x.label ?? x.key).localeCompare(y.label ?? y.key))]);
}
