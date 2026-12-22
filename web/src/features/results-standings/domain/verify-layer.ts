export type TrustLayer = "member_upload" | "confirmed";
export type ConfirmRole = "rider" | "pull" | "producer";

export function confirmResult(layer: TrustLayer, role: ConfirmRole | null): TrustLayer {
  if (role === "rider" || role === "pull" || role === "producer") return "confirmed";
  return layer;
}

export function flagOrAppeal(status: "clear" | "flagged" | "appealed", action: "flag" | "appeal" | "resolve"): "clear" | "flagged" | "appealed" {
  if (action === "flag") return "flagged";
  if (action === "appeal") return "appealed";
  return "clear";
}

export function nonRegisteredMatch(registered: boolean, barnHit: boolean): "registered" | "non_registered" | "unknown" {
  if (registered) return "registered";
  if (barnHit) return "non_registered";
  return "unknown";
}
