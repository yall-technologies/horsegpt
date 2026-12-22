"use server";
import { getMe } from "@core/supabase/server";
import { claimTokenFor } from "../services/claim-token-for";

export async function mintClaimInvite(entity: string): Promise<string | null> {
  const me = await getMe();
  if (!me || !entity) return null;
  return claimTokenFor(entity);
}
