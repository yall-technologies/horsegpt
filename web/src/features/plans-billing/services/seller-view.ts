import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SellerState } from "../domain/seller-state";
import { sellerAccount } from "./seller-account";
import { stripeReady } from "./stripe-ready";
import { syncSeller } from "./sync-seller";

export type SellerView = {
  on: boolean; row: string | null; account: boolean; state: SellerState; needs: string[]; due_at: string | null; cleared: boolean; stale: boolean;
  under_18: boolean; under_13: boolean; minors_on: boolean; has_parent: boolean; asked_parent: boolean;
  /** Whoever opened the account can't be paid for this seller any more. */ again: boolean;
  /** Another linked parent opened it, and only they go on with it. */ other: boolean;
};

async function read(child: string | null) {
  const { data, error } = await (await supabaseServer()).rpc("seller_signup_view", { p_child: child });
  return { view: (data as SellerView | null) ?? null, refused: error?.message.includes("HG_NOT_PARENT") === true };
}

/** The seller's page: what we last heard, after asking Stripe again when that is old. `old` means Stripe didn't answer. */
export async function sellerView(child: string | null): Promise<{ view: SellerView | null; refused: boolean; old: boolean }> {
  const first = await read(child);
  if (!first.view?.row || !first.view.on || !first.view.stale || !stripeReady()) return { ...first, old: false };
  try {
    const account = await sellerAccount(first.view.row);
    if (account) await syncSeller(account);
  } catch (e) {
    console.error("seller.sync", e instanceof Error ? e.message : e);
    return { ...first, old: true };
  }
  return { ...(await read(child)), old: false };
}
