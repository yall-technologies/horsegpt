// Shapes of member-added sport results (phone-safe: types only).
import type { SportResultStatus } from "./sport-results-core";

/** Trust levels a member-added sport result can carry (4 = member added, 5 = from a source link). */
export type TrustLevel = 4 | 5;
export type SportResult = {
  id: string; discipline_id: string; event_name: string; event_date: string; location: string | null; class_name: string | null;
  place: number | null; horse_name: string; rider_name: string | null; extra_person: string | null; score_text: string | null;
  money: number | null; source_url: string | null; source_note: string | null; trust_level: TrustLevel; status: SportResultStatus;
  submitted_by: string; review_note: string | null; reviewed_at: string | null; appealed_at: string | null; created_at: string;
};
export type SportLog = { upload_id: string; action: string; note: string | null; evidence_url: string | null; created_at: string };
