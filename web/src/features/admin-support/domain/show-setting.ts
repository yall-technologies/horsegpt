import type { SettingRow } from "./setting-row";

/** The value as text in the edit box (empty for an empty value). */
export function showSetting(row: Pick<SettingRow, "value" | "value_kind">): string {
  if (row.value == null) return "";
  if (row.value_kind === "json") return JSON.stringify(row.value, null, 2);
  return String(row.value);
}
