export type OfficialAlert = { id: string; event: string; headline: string; severe: boolean; what: string | null };

type Feature = { id?: string; properties?: { event?: string; headline?: string; severity?: string; instruction?: string | null; status?: string } };
const INSTRUCTION_MAX = 600, HEADLINE_MAX = 300, ALERTS_MAX = 5;

/** The weather service's answer cut down to what a screen shows. Tests and drills are left out; the worst come first. */
export function readAlerts(body: unknown): OfficialAlert[] {
  const list = (body as { features?: Feature[] } | null)?.features;
  if (!Array.isArray(list)) return [];
  return list.flatMap((f, i) => {
    const p = f.properties;
    if (!p?.event || (p.status && p.status !== "Actual")) return [];
    return [{
      id: f.id ?? String(i), event: p.event, headline: (p.headline ?? p.event).slice(0, HEADLINE_MAX),
      severe: p.severity === "Extreme" || p.severity === "Severe", what: p.instruction?.trim().slice(0, INSTRUCTION_MAX) || null,
    }];
  }).sort((a, b) => Number(b.severe) - Number(a.severe)).slice(0, ALERTS_MAX);
}
