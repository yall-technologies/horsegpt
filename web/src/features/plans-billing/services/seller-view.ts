import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import type { SellerState } from "../domain/seller-state";
import { stripeReady } from "./stripe-ready";
import { syncSeller } from "./sync-seller";

export type SellerView = {
  on: boolean; row: string | null; account: boolean; state: SellerState; needs: string[]; due_at: string | null; cleared: boolean; stale: boolean;
  under_18: boolean; under_13: boolean; minors_on: boolean; has_parent: boolean; asked_parent: boolean; parent_ok: boolean;
};

async function read(child: string | null) {
  const { data, error } = await (await supabaseServer()).rpc("seller_signup_view", { p_child: child });
  return { view: (data as SellerView | null) ?? null, refused: error?.message.includes("HG_NOT_PARENT") === true };
}

/** The Stripe account saved for a row. */
export async function sellerAccount(row: string): Promise<string | null> {
  const got = await supabaseService()?.rpc("svc_seller_account", { p_row: row });
  if (!got || got.error) throw new Error(got?.error?.message ?? "no server key");
  return (got.data as string | null) ?? null;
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
