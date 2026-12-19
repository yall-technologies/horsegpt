// Typed policy and kill-switch registry: every runtime rule, where its live value lives, and its outer bounds.
// Admin panel and code read this one list; values stay in the database.
import { PLAN_LIMITS } from "./plan-limits";
import { SETTINGS } from "./settings";
import { SWITCHES } from "./switches";

export const POLICIES = { ...SETTINGS, ...SWITCHES, ...PLAN_LIMITS } as const;
export type PolicyKey = keyof typeof POLICIES;
