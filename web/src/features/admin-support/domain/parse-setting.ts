import type { SettingRow } from "./setting-row";

type Rule = Pick<SettingRow, "value_kind" | "min_value" | "max_value" | "max_length" | "nullable">;

/** Turns what the admin typed into the value to save, or a plain reason it doesn't fit the setting's rule.
 *  Same rule as horsegpt.setting_problem(); the database checks again on every write. */
export function parseSetting(rule: Rule, raw: string): { value: unknown } | { error: string } {
  const text = raw.trim();
  if (text === "") return rule.nullable ? { value: null } : { error: "This one can't be empty." };
  switch (rule.value_kind) {
    case "integer":
    case "number": {
      const n = Number(text.replace(/,/g, ""));
      if (!Number.isFinite(n)) return { error: "Type a number." };
      if (rule.value_kind === "integer" && !Number.isInteger(n)) return { error: "Type a whole number." };
      if ((rule.min_value != null && n < rule.min_value) || (rule.max_value != null && n > rule.max_value))
        return { error: `Pick a number from ${rule.min_value ?? "any"} to ${rule.max_value ?? "any"}.` };
      return { value: n };
    }
    case "boolean":
      return text === "true" || text === "false" ? { value: text === "true" } : { error: "Pick on or off." };
    case "text":
    case "timezone":
      return rule.max_length != null && text.length > rule.max_length
        ? { error: `Keep it to ${rule.max_length} characters.` } : { value: text };
    default:
      try { return { value: JSON.parse(text) as unknown }; } catch { return { error: "That isn't valid. Check the brackets and quotes." }; }
  }
}
