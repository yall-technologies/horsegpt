import type { FeedPost } from "@/lib/social-card";
export type Offspring = {
  animal_id: string; name: string; unnamed: boolean; sex: string | null; color: string | null; foal_year: number | null; dam: string | null; sire: string | null; photo: string | null; for_sale: boolean;
  how: "tied" | "named"; state: "shown" | "hidden" | "suggested"; programs: string[];
};
export type WallPost = { post: FeedPost; state: "shown" | "waiting" | "hidden"; foal: { id: string; name: string } | null };
export type FoalIn = { id: string; name: string; in: boolean };
export type OffspringDeadline = { stallion_id: string; stallion: string; program_id: string; program: string; label: string; due_on: string; fee_cents: number | null; applies_year: number | null; foals: FoalIn[] };
export type NearEvent = { event_id: string; slug: string; name: string; starts_on: string; city: string | null; state: string | null; foals: string[]; miles: number | null };
export type TagRule = "anyone" | "approve" | "nobody";
