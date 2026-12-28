import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { PatternSize } from "../domain/run-types";

// What staff reads for the video app. The database refuses anyone who isn't staff.
export type ReportRow = { id: string; log_id: string; reason: string; note: string | null; reporter_name: string | null; owner_name: string | null; horse_name: string | null; hidden: boolean; created_at: string; same_run: number };
export type ModelRow = { id: string; key: string; name: string; used_for: string; licence: string; licence_url: string | null; proof: string | null; cleared: boolean; enabled: boolean };
export type StaffPattern = { key: string; name: string; turn_word: string; sizes: PatternSize[]; active: boolean; sort: number };
export type SourceRow = {
  id: string; event_name: string; stream_url: string; association: string | null; filming_rule: string | null; permission_proof: string | null;
  claim_fee_cents: number | null; ad_fee_percent: number | null; ad_member_percent: number | null; enabled: boolean; clips: number; waiting: number; created_at: string;
};
export type ClaimRow = { id: string; event_name: string; draw_no: number; horse_name: string | null; rider_name: string | null; claimer: string | null; claimed_horse: string | null; claimed_at: string };
export type HiddenRow = { log_id: string; owner_name: string | null; horse_name: string | null; run_on: string; hidden_at: string };

async function staffRows<T>(fn: string): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc(fn);
  return loaded(data as T[] | null, error, fn);
}

export const openReports = () => staffRows<ReportRow>("admin_video_reports");
export const videoModels = () => staffRows<ModelRow>("admin_video_models");
export const eventSources = () => staffRows<SourceRow>("admin_video_sources");
export const waitingClaims = () => staffRows<ClaimRow>("admin_video_claims");
export const hiddenRuns = () => staffRows<HiddenRow>("admin_video_runs_hidden");
/** Every pattern, the ones that are off too. */
export const staffPatterns = () => staffRows<StaffPattern>("admin_video_patterns");
