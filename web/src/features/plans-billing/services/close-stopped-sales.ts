import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { closeSellerPage } from "./close-seller-page";

type Svc = NonNullable<ReturnType<typeof supabaseService>>;

/** Closes every open card page whose seller can't be paid any more. All are tried; one that didn't close is an error at the end. */
export async function closeStoppedSales(svc: Svc): Promise<void> {
  const { data, error } = await svc.rpc("svc_seller_charges_to_close", {});
  if (error) throw new Error(`seller pages to close: ${error.message}`);
  let failed: unknown = null;
  for (const c of (data ?? []) as { id: string; session_id: string }[]) {
    try { await closeSellerPage(svc, c.id, c.session_id); } catch (e) { failed = e; }
  }
  if (failed) throw failed;
}
