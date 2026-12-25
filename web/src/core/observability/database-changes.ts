import type { CiState } from "./commandCenterSnapshot.ts";

export type ListedFile = { name?: string; type?: string };

const CHANGE_FILE = /^\d{14}_\w+\.sql$/;

/** How many change files a folder listing holds. Null when it didn't load. */
export function countedChanges(files: ListedFile[] | null): number | null {
  return Array.isArray(files) ? files.filter((f) => f.type === "file" && CHANGE_FILE.test(f.name ?? "")).length : null;
}

/** That check also fails when only the site is behind, so a failure never blames the database alone. */
export const COMPARED_WORDS: Record<CiState, string> = {
  passing: "The last check found code, site and database matching",
  failing: "The last check of code, site and database found a difference",
  pending: "Code, site and database are being checked now",
  unknown: "The last check of code, site and database isn't known",
};
