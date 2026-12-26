// Plain types and small helpers for barn care screens (checklists, places, feed board, stock, tack). Safe on server and client.
export const TIMES = ["morning", "noon", "evening", "night"] as const;
export type FeedTime = (typeof TIMES)[number];
export const TIME_LABEL: Record<string, string> = { morning: "Morning", noon: "Noon", evening: "Evening", night: "Night", any: "Any time" };

export type CheckItem = { key: string; label: string };
export type Checklist = { id: string; name: string; timeOfDay: string | null; items: CheckItem[]; active: boolean; barnId: string | null };
export type Progress = { id: string; name: string; timeOfDay: string | null; done: number; total: number; different: boolean };

export const PLACE_KINDS = ["stall", "paddock", "pasture", "arena", "round_pen", "wash_rack", "other"] as const;
export const PLACE_LABEL: Record<string, string> = { stall: "Stall", paddock: "Paddock", pasture: "Pasture", arena: "Arena", round_pen: "Round pen", wash_rack: "Wash rack", other: "Other" };
export type Place = { id: string; name: string; kind: string; capacity: number | null; notes: string | null };
export type Assignment = { id: string; placeId: string; animalId: string; startsOn: string; endsOn: string | null };
export type Turnout = { id: string; name: string; placeId: string | null; days: number[]; outAt: string | null; inAt: string | null; animalIds: string[]; notes: string | null };
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** `to` makes the amount a range, `step` is its place in the mix, `photo` is the stored picture of the bag. */
export type FeedLine = { kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean; to?: number | null; step?: number | null; photo?: string | null };
export type BoardRow = { animalId: string; name: string; time: string; planId: string; items: FeedLine[]; ticked: boolean; ateAll: boolean | null; note: string | null };
export type FeedItem = { id: string; planId: string; kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean; notes: string | null };
export type FeedPlan = { id: string; animalId: string; time: string; notes: string | null; items: FeedItem[] };
export const FEED_KINDS = ["hay", "grain", "supplement", "medication", "water", "other"] as const;

export const STOCK_KINDS = ["hay", "grain", "supplement", "bedding", "medicine", "fly_control", "other"] as const;
export const STOCK_LABEL: Record<string, string> = { hay: "Hay", grain: "Grain", supplement: "Supplement", bedding: "Bedding", medicine: "Medicine", fly_control: "Fly control", other: "Other" };
export type Stock = { id: string; name: string; kind: string; unit: string | null; onHand: number; usePerDay: number | null; reorderDays: number; daysLeft: number | null; notes: string | null; reorderAt?: number | null };
/** At or under the "order more at" amount somebody set. */
export const atReorder = (onHand: number, reorderAt: number | null | undefined) => reorderAt != null && onHand <= reorderAt;
export const isLow = (s: Pick<Stock, "daysLeft" | "reorderDays"> & { onHand?: number; reorderAt?: number | null }) =>
  (s.daysLeft != null && s.daysLeft <= s.reorderDays) || atReorder(s.onHand ?? Infinity, s.reorderAt);
/** "About 5 days left" / "Out" / "Add a daily use to see days left". */
export function leftWords(s: Pick<Stock, "daysLeft" | "onHand" | "usePerDay">): string {
  if (s.onHand <= 0) return "Out";
  if (s.daysLeft == null) return "Add a daily use to see days left";
  const d = s.daysLeft;
  return d < 1 ? "Less than a day left" : `About ${Math.round(d * 10) / 10} ${Math.round(d * 10) / 10 === 1 ? "day" : "days"} left`;
}

export const TACK_KINDS = ["saddle", "bridle", "tack", "blanket", "other"] as const;
export const TACK_LABEL: Record<string, string> = { saddle: "Saddle", bridle: "Bridle", tack: "Other tack", blanket: "Blanket", other: "Other" };
export type Tack = { id: string; name: string; kind: string; serial: string | null; animalId: string | null; brand: string | null; size: string | null; fit: string | null; fitOn: string | null; notes: string | null };

/** A key for a checklist item from its words: letters, digits, dash, up to 40. Unique within a list. */
export function itemKeys(labels: string[]): CheckItem[] {
  const seen = new Set<string>();
  const out: CheckItem[] = [];
  for (const raw of labels) {
    const label = raw.trim().slice(0, 80);
    if (!label) continue;
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34) || "item";
    let key = base, n = 2;
    while (seen.has(key)) key = `${base}-${n++}`;
    seen.add(key);
    out.push({ key, label });
  }
  return out;
}
export const STARTER_ITEMS: Record<string, string[]> = {
  morning: ["Check every horse over", "Fresh water in every trough", "Morning feed", "Turn out", "Pick stalls"],
  evening: ["Bring horses in", "Evening feed", "Check water", "Check blankets", "Lock up tack room"],
};
