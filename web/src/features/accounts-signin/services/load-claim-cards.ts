import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type ClaimCard = {
  animal_id: string;
  horse_name: string;
  barn_name: string | null;
  sex: string | null;
  breed: string | null;
  claim_status: string;
  score: number;
  route: string;
};

export async function loadClaimCards(): Promise<ClaimCard[]> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("lane1_matched_horses");
  if (error || !data) return [];
  return data as ClaimCard[];
}
