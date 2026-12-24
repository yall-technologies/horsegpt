import "server-only";
import type { supabaseService } from "@core/supabase/service";

type Service = NonNullable<ReturnType<typeof supabaseService>>;

/** Saves the break and cancel state from Stripe's own copy of a subscription. Older news never overwrites newer. */
export async function saveSubscriptionState(svc: Service, sub: Record<string, unknown>, at: number): Promise<string | null> {
  const { error } = await svc.rpc("svc_subscription_state", { p_sub: sub, p_at: at });
  return error?.message ?? null;
}
