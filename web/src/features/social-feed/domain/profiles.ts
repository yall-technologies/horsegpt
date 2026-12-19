import { CAP_SLUG } from "../config/caps.ts";
export const KINDS = ["farm", "business", "rider", "trainer", "event", "producer"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = {
  farm: "Farm or ranch", business: "Business", rider: "Rider", trainer: "Trainer", event: "Event", producer: "Event producer",
};
export type Profile = {
  id: string; kind: Kind; slug: string; name: string; is_minor: boolean; owner_id: string; about: string | null;
  city: string | null; state: string | null; website: string | null; disciplines: string[]; event_start: string | null;
  event_end: string | null; venue: string | null; visibility: "members" | "private"; photo_path: string | null; hidden_at?: string | null;
};
export function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, CAP_SLUG);
}
