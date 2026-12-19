// Admin and support: public door. Pure pieces only (safe on the phone).
export { parseSetting } from "./domain/parse-setting";
export { groupSettings } from "./domain/group-settings";
export type { SettingRow, SettingKind } from "./domain/setting-row";
export { parsePlanLimits } from "./domain/parse-plan-limits";
export { PLAN_LIMIT_FIELDS, PRIORITY_CHOICES } from "./domain/plan-limit-fields";
export type { PlanLimitRow, PlanLimitKey } from "./domain/plan-limit-row";
export { parsePhoneCountry } from "./domain/parse-phone-country";
export type { PhoneCountryRow } from "./domain/phone-country-row";
export { manifest } from "./manifest";
export { parseAiAccount, type AiAccountInput } from "./domain/parse-ai-account";
export { parseAiModel } from "./domain/parse-ai-model";
export { parseAiPreset, type AiPresetInput } from "./domain/parse-ai-preset";
export type { AiPool } from "./domain/ai-pool-rows";
