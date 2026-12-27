import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { sellerAccount } from "./seller-account";
import { staffSellerView } from "./staff-seller-view";
import { syncSeller } from "./sync-seller";

/** Staff let a seller start over. Stripe is asked first, so an account it has opened again is never set aside. Answers what went wrong, or null. */
export async function startSellerOver(user: string, reason: string): Promise<string | null> {
  const view = await staffSellerView(user);
  if (!view) return "That didn't save. Nothing changed. Try again.";
  try {
    const account = view.row && view.state !== "none" ? await sellerAccount(view.row) : null;
    if (account) await syncSeller(account);
  } catch (e) {
    console.error("seller.start_over", e instanceof Error ? e.message : e);
    return "Stripe didn't answer, so nothing changed. Try again in a minute.";
  }
  const { error } = await (await supabaseServer()).rpc("admin_seller_start_over", { p_user: user, p_reason: reason });
  if (!error) return null;
  if (error.message.includes("HG_NOT_CLOSED")) return "Stripe hasn't closed this seller's account, so there is nothing to start over. Nothing changed.";
  if (error.message.includes("HG_NOT_ALLOWED")) return "You can't do this for yourself or your own child, and only the Owner can do it for another admin.";
  if (error.message.includes("HG_OFF")) return "Seller sign-up is switched off. Nothing changed.";
  return "That didn't save. Nothing changed. Try again.";
}
