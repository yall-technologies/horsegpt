import { FEED_CATEGORY, STOCK_CATEGORY, type Kind } from "./kinds.ts";

// ---------- Details per kind (listings.details jsonb) ----------

export type DetailField = { key: string; label: string; type: "text" | "number" | "select" | "yesno"; options?: string[]; hint?: string; max?: number };
export const DETAIL_FIELDS: Partial<Record<Kind, DetailField[]>> = {
  tack: [
    { key: "category", label: "Category", type: "select", options: ["Saddle", "Bridle or headstall", "Bit", "Saddle pad", "Blanket or sheet", "Boots and wraps", "Halter and lead", "Other"] },
    { key: "condition", label: "Condition", type: "select", options: ["New", "Like new", "Good", "Fair", "Needs work"] },
    { key: "size", label: "Size", type: "text", hint: "Seat size, horse size, or measurements", max: 40 },
    { key: "brand", label: "Brand or maker", type: "text", max: 60 },
  ],
  equipment: [
    { key: "category", label: "Category", type: "select", options: ["Panels and gates", "Feeders and waterers", "Arena equipment", "Barn and stall", "Tractor or implement", STOCK_CATEGORY, FEED_CATEGORY, "Other"] },
    { key: "stock_head", label: "Number of animals", type: "number", hint: "For cattle and other stock" },
    { key: "condition", label: "Condition", type: "select", options: ["New", "Like new", "Good", "Fair", "Needs work"] },
    { key: "size", label: "Size or count", type: "text", max: 40 },
  ],
  trailer: [
    { key: "make", label: "Make", type: "text", max: 40, hint: "For example Featherlite or Sundowner" },
    { key: "year", label: "Year", type: "number" },
    { key: "horse_count", label: "Horses it carries", type: "number" },
    { key: "living_quarters", label: "Living quarters", type: "yesno" },
    { key: "hitch", label: "Hitch", type: "select", options: ["Gooseneck", "Bumper pull"] },
  ],
  property: [
    { key: "acres", label: "Acres", type: "number" },
    { key: "stalls", label: "Stalls", type: "number" },
    { key: "arena", label: "Arena", type: "select", options: ["None", "Outdoor", "Covered", "Indoor", "Indoor and outdoor"] },
    { key: "house", label: "House", type: "text", max: 60, hint: "For example 3 bed, 2 bath" },
  ],
  horse_lease: [
    { key: "terms", label: "Lease terms", type: "text", max: 200, hint: "Length, where the horse stays, who pays shoeing and vet" },
    { key: "days_per_week", label: "Riding days a week", type: "number" },
  ],
  horse_share: [
    { key: "terms", label: "Share terms", type: "text", max: 200, hint: "Which days, what's included" },
    { key: "days_per_week", label: "Riding days a week", type: "number" },
  ],
  rehome: [
    { key: "rescue_org", label: "Listed by a rescue", type: "yesno" },
    { key: "requirements", label: "What the new home needs", type: "text", max: 300, hint: "For example a companion horse, no stalls, an experienced rider" },
  ],
  stallion_service: [
    { key: "methods", label: "Breeding methods", type: "select", options: ["Live cover", "Cooled shipped", "Frozen", "Cooled or frozen", "All methods"] },
    { key: "season", label: "Breeding season", type: "number" },
  ],
};

export type Details = Record<string, string | number | boolean>;
export function readDetails(kind: Kind, get: (k: string) => string): Details {
  const out: Details = {};
  for (const d of DETAIL_FIELDS[kind] ?? []) {
    const raw = get(`d_${d.key}`).trim();
    if (!raw) continue;
    if (d.type === "number") { const n = Number(raw); if (Number.isFinite(n) && n >= 0) out[d.key] = Math.min(n, 100_000); }
    else if (d.type === "yesno") out[d.key] = raw === "yes";
    else if (d.type === "select") { if (d.options?.includes(raw)) out[d.key] = raw; }
    else out[d.key] = raw.slice(0, d.max ?? 120);
  }
  return out;
}
// Facts list for the listing page: [label, value] pairs in the kind's order.
export function detailPairs(kind: string, details: unknown): [string, string][] {
  const d = (details && typeof details === "object" ? details : {}) as Record<string, unknown>;
  return (DETAIL_FIELDS[kind as Kind] ?? []).filter((f) => d[f.key] !== undefined && d[f.key] !== "" && d[f.key] !== null)
    .map((f) => [f.label, f.type === "yesno" ? (d[f.key] ? "Yes" : "No") : f.key === "acres" ? `${d[f.key]} acres` : String(d[f.key])]);
}
