// Trips: the standard hauling checklist and the general papers rules. No server imports (unit-testable).

export type CheckItem = { key: string; label: string; done: boolean };

// A standard packing and hauling list for a road trip with horses. General horse-care practice, kept short.
export const STANDARD_CHECKLIST: readonly string[] = [
  "Water from home (or a water jug) and buckets",
  "Hay and feed for the whole trip, plus one extra day",
  "Hay net or bag",
  "Coggins papers for every horse",
  "Health certificate (CVI) if crossing a state line",
  "Brand or ownership papers if the state asks",
  "Equine first-aid kit and thermometer",
  "Halters and lead ropes (and a spare)",
  "Shipping boots or wraps",
  "Fly spray and sunscreen",
  "Muck fork, broom and manure bags",
  "Spare trailer tire, jack and lug wrench",
  "Check trailer tires, lights, brakes and hitch",
  "Vet and emergency phone numbers written down",
  "Tack, saddle pads and grooming kit",
  "Blankets or sheets for the weather",
];

export const keyOf = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "item";

export function standardChecklist(): CheckItem[] {
  return STANDARD_CHECKLIST.map((label) => ({ key: keyOf(label), label, done: false }));
}

/** Reads a stored checklist safely (the column is jsonb and could hold anything). */
export function readChecklist(v: unknown): CheckItem[] {
  if (!Array.isArray(v)) return [];
  const out: CheckItem[] = [];
  const seen = new Set<string>();
  for (const x of v) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const label = typeof o.label === "string" ? o.label.trim().slice(0, 120) : "";
    if (!label) continue;
    let key = typeof o.key === "string" && o.key ? o.key.slice(0, 60) : keyOf(label);
    while (seen.has(key)) key = `${key}-x`;
    seen.add(key);
    out.push({ key, label, done: o.done === true });
  }
  return out.slice(0, 80);
}

// The state import rules live with each state's animal health office and change often. We never invent
// per-state rules: the screen shows the general US rule and always links to USDA APHIS, which lists every
// state's requirements and contacts. URL given in the build brief; it could not be loaded from the build
// machine (network blocked), so it is unverified there.
export const APHIS_STATE_RULES_URL = "https://www.aphis.usda.gov/livestock-poultry-disease/animal-disease-traceability/interstate-livestock-movement";

/** How many months a Coggins (EIA) test is commonly accepted for. Most states: 12; a few ask for 6. */
export const COGGINS_MONTHS = 12;

export type PaperState = "ok" | "old" | "missing";

/** Is a test date within N months before the trip's leave date? */
export function paperStatus(date: string | null, leaveOn: string, months = COGGINS_MONTHS): PaperState {
  if (!date) return "missing";
  const d = new Date(`${leaveOn}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return date >= d.toISOString().slice(0, 10) ? "ok" : "old";
}
