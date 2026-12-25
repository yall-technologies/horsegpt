import type { CiState } from "./commandCenterSnapshot.ts";

export type ListedFile = { name?: string; type?: string };

const CHANGE_FILE = /^\d{14}_\w+\.sql$/;

/** How many change files a folder listing holds. Null when it didn't load. */
export function countedChanges(files: ListedFile[] | null): number | null {
  return Array.isArray(files) ? files.filter((f) => f.type === "file" && CHANGE_FILE.test(f.name ?? "")).length : null;
}

/** The count is only a fact about the live database while the last comparison found no difference. */
export const COMPARED_WORDS: Record<CiState, string> = {
  passing: "The live database matched the code",
  failing: "The live database did not match the code",
  pending: "Being compared with the code now",
  unknown: "The last comparison with the code isn't known",
};
