export const BRAND_CASCADE = ["haulroute", "tradingpost"] as const;

export function brandCascadeTargets(): readonly string[] {
  return BRAND_CASCADE;
}
