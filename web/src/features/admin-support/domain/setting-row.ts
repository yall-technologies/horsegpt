// One setting as the admin screen sees it: its value plus the rule stored beside it in horsegpt.system_settings.
export type SettingKind = "integer" | "number" | "boolean" | "text" | "timezone" | "json";
export type SettingRow = {
  key: string; value: unknown; description: string; owner_only: boolean; updated_at: string;
  value_kind: SettingKind; min_value: number | null; max_value: number | null; max_length: number | null;
  nullable: boolean; label: string | null; category: string; unit: string | null;
};
