import type { SourceTag } from "./source.ts";

// One competition result as the record pages show it, and one already saved in the database.
export type ResultRow = {
  id: string; date: string | null; event: string; city?: string | null; producer?: string | null; className?: string | null;
  place: number | null; tie?: boolean; money: number | null; rider: string | null; time?: string | null; division?: string | null;
  source: SourceTag; status: "official" | "corrected" | "unofficial" | "from-upload" | "added-by-rider" | "confirmed"; note?: string | null;
  /** The day the show posted or corrected it. */
  statusOn?: string | null;
};

export type ExistingResult = {
  id: string; horse_name: string | null; rider: string | null; owner?: string | null; event: string; place_name?: string | null;
  date: string | null; place: number | null; money: number | null; producer?: string | null; source: string; class_name?: string | null;
  time?: string | null; division?: string | null; has_pedigree: boolean;
};
