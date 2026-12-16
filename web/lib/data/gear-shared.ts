// Plain types and lists for tack and gear that the screens (client) can import. The database reads live in gear.ts (server only).
import type { GearDetails } from "@/lib/tack-extra";

export const GEAR_KINDS = ["saddle", "bridle", "tack", "blanket", "trailer", "truck", "tool", "other"] as const;
export const GEAR_LABEL: Record<string, string> = { saddle: "Saddle", bridle: "Bridle", tack: "Other tack", blanket: "Blanket", trailer: "Trailer", truck: "Truck", tool: "Tool", other: "Other" };
export type Gear = { id: string; name: string; kind: string; serial: string | null; animalId: string | null; notes: string | null; photos: string[]; details: GearDetails; raw: unknown };
