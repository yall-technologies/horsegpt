import { FIELD } from "../config/limits.ts";
// Sports that have no published results we can hold, so members add them (W9: the list is the database list
// "upload_sports" in results_lists, edited in the Results studio; ids match equine_db.disciplines in the results
// database). Each item's extra says what its "also" person and its score are called.
export type UploadSport = { id: string; label: string; extra: string; score: string };
export type UploadSportId = string;
type ListRow = { item_key: string; label: string; extra: Record<string, unknown> | null };

const word = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v : fallback);
export const uploadSports = (rows: ListRow[]): UploadSport[] =>
  rows.map((r) => ({ id: r.item_key, label: r.label, extra: word(r.extra?.extra, "Also"), score: word(r.extra?.score, "Score") }));
export const isUploadSport = (s: unknown, sports: UploadSport[]): s is UploadSportId => sports.some((x) => x.id === s);
export const sportLabel = (id: string, sports: UploadSport[]) => sports.find((x) => x.id === id)?.label ?? id;

export type SportResultStatus = "pending" | "approved" | "rejected" | "disputed";
export const STATUS_WORDS: Record<SportResultStatus, string> = {
  pending: "Waiting for review (doesn't count yet)",
  approved: "Reviewed",
  rejected: "Not approved",
  disputed: "Disputed, back in review",
};

export const isHttpUrl = (s: string) => /^https?:\/\/[^ ]{4,}$/.test(s) && s.length <= FIELD.link;
