export type OfficialAlert = { id: string; event: string; headline: string; severe: boolean; what: string | null; cut: boolean };
/** `more` is how many warnings are in effect past the ones shown. */
export type OfficialAnswer = { alerts: OfficialAlert[]; more: number };

type Feature = { id?: string; properties?: { event?: string; headline?: string; severity?: string; instruction?: string | null; status?: string } } | null;
const INSTRUCTION_MAX = 600, HEADLINE_MAX = 300, ALERTS_MAX = 5;

/**
 * The weather service's answer cut down to what a screen shows. Tests and drills are left out; the worst come first.
 * Null when the answer can't be read: that is "we couldn't check", never "no warnings".
 */
export function readAlerts(body: unknown): OfficialAnswer | null {
  const list = (body as { features?: Feature[] } | null)?.features;
  if (!Array.isArray(list)) return null;
  const known = list.filter((f) => f?.properties?.event);
  if (list.length > 0 && known.length === 0) return null;
  const alerts = known.flatMap((f, i): OfficialAlert[] => {
    const p = f?.properties;
    if (!p?.event || (p.status && p.status !== "Actual")) return [];
    const what = p.instruction?.trim() ?? "", headline = p.headline ?? p.event;
    return [{
      id: f?.id ?? String(i), event: p.event, headline: headline.slice(0, HEADLINE_MAX), severe: p.severity === "Extreme" || p.severity === "Severe",
      what: what.slice(0, INSTRUCTION_MAX) || null, cut: what.length > INSTRUCTION_MAX || headline.length > HEADLINE_MAX,
    }];
  }).sort((a, b) => Number(b.severe) - Number(a.severe));
  return { alerts: alerts.slice(0, ALERTS_MAX), more: Math.max(0, alerts.length - ALERTS_MAX) };
}
