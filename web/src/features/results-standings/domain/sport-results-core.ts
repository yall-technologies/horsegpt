import { FIELD } from "../config/limits.ts";
// Sports that have no published results we can hold (Dec 16 2026: their associations ban collection or publish
// nothing readable), so members add them. Ids match equine_db.disciplines in the results database.
export const UPLOAD_SPORTS = [
  { id: "vaulting", label: "Vaulting", extra: "Lunger", score: "Score" },
  { id: "racing_arabian", label: "Arabian racing", extra: "Trainer", score: "Time" },
  { id: "racing_other", label: "Mule and other racing", extra: "Trainer", score: "Time" },
  { id: "mounted_shooting", label: "Mounted shooting", extra: "Club or team", score: "Time with penalties" },
  { id: "working_equitation", label: "Working equitation", extra: "Trainer", score: "Score or time" },
] as const;
export type UploadSportId = (typeof UPLOAD_SPORTS)[number]["id"];
export const isUploadSport = (s: unknown): s is UploadSportId => UPLOAD_SPORTS.some((x) => x.id === s);
export const sportLabel = (id: string) => UPLOAD_SPORTS.find((x) => x.id === id)?.label ?? id;

export type SportResultStatus = "pending" | "approved" | "rejected" | "disputed";
export const STATUS_WORDS: Record<SportResultStatus, string> = {
  pending: "Waiting for review (doesn't count yet)",
  approved: "Reviewed",
  rejected: "Not approved",
  disputed: "Disputed, back in review",
};

export const isHttpUrl = (s: string) => /^https?:\/\/[^ ]{4,}$/.test(s) && s.length <= FIELD.link;
