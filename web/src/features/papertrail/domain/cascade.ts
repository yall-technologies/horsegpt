export const COGGINS_CASCADE = [
  "vetvault", "stablebook", "showday", "showoffice", "haulroute", "barnboss", "stallionrow", "tradingpost", "daysheet", "ranchsky",
] as const;

export const REGISTRATION_CASCADE = ["stablebook", "papertrail", "stallionrow", "herdbook", "brandbook"] as const;

export function cogginsCascadeTargets(): readonly string[] {
  return COGGINS_CASCADE;
}

export function registrationCascadeTargets(): readonly string[] {
  return REGISTRATION_CASCADE;
}
