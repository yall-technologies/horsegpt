import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SellerState } from "../domain/seller-state";

export type StaffSellerView = {
  row: string | null; on: boolean; state: SellerState; cleared: boolean;
  /** Stripe closed an account and the seller can't go on by themselves. */ stuck: boolean;
  /** Each time staff let them start over, newest first. */ starts: { at: string; by: string | null; reason: string | null }[];
};

/** What staff see about a seller. Null: it didn't load. */
export async function staffSellerView(user: string): Promise<StaffSellerView | null> {
  const { data, error } = await (await supabaseServer()).rpc("admin_seller_view", { p_user: user });
  return error ? null : (data as StaffSellerView);
}
