// The shape of one runtime rule. The live VALUE is a database row changed on the admin panel (logged to audit_log);
// code keeps only where it lives, its kind, the outer bounds no admin edit may cross, and what happens when it is off.
export type PolicyTable = "system_settings" | "feature_flags" | "plans";
export type PolicyKind = "integer" | "number" | "boolean" | "text" | "timezone" | "json";
export type PolicySpec = {
  readonly table: PolicyTable;
  readonly kind: PolicyKind;
  readonly owner: string;
  readonly min?: number;
  readonly max?: number;
  readonly maxLength?: number;
  /** For switches: what members see while it is off (safe fallback). */
  readonly whenOff?: string;
};
