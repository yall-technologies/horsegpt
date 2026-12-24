import "server-only";
import type { supabaseService } from "@core/supabase/service";

type Svc = NonNullable<ReturnType<typeof supabaseService>>;

/** Files a Stripe dispute with the sale it is about, so Admin can open its evidence pack. saleRef: the Learn sale, when known. */
export async function saveDispute(svc: Svc, dispute: Record<string, unknown>, saleRef: string | null): Promise<void> {
  const { error } = await svc.rpc("svc_dispute_save", { p_dispute: dispute, p_sale_ref: saleRef });
  if (error) throw new Error(`dispute: ${error.message}`);
}
