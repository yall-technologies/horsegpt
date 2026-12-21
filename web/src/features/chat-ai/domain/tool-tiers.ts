import { TIER_HIGH_RISK, TIER_NAVIGATE, TIER_READ, TIER_SAFE_WRITE } from "./lane5-limits.ts";

export type RiskTier = typeof TIER_READ | typeof TIER_NAVIGATE | typeof TIER_SAFE_WRITE | typeof TIER_HIGH_RISK;

export type TierDecision =
  | { run: "now" }
  | { run: "log_undo" }
  | { run: "confirm" }
  | { run: "off"; reason: string };

export function decideTier(tier: RiskTier, enabled: boolean, confirmed: boolean): TierDecision {
  if (!enabled) return { run: "off", reason: "This tool is switched off." };
  if (tier === TIER_READ || tier === TIER_NAVIGATE) return { run: "now" };
  if (tier === TIER_SAFE_WRITE) return { run: "log_undo" };
  if (tier === TIER_HIGH_RISK && !confirmed) return { run: "confirm" };
  if (tier === TIER_HIGH_RISK && confirmed) return { run: "now" };
  return { run: "off", reason: "Unknown tier." };
}

export type UndoLog = {
  tool_key: string;
  before_json: Record<string, unknown>;
  after_json: Record<string, unknown>;
  status: "done" | "undone";
};

export function applySafeWrite(toolKey: string, before: Record<string, unknown>, after: Record<string, unknown>): UndoLog {
  return { tool_key: toolKey, before_json: before, after_json: after, status: "done" };
}

export function undoSafeWrite(log: UndoLog): { state: Record<string, unknown>; log: UndoLog } {
  return { state: log.before_json, log: { ...log, status: "undone" } };
}
