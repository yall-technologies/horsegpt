import "server-only";
import { supabaseService } from "@core/supabase/service";

/** Records an Idempotency-Key for payment, cart and payout routes. Duplicate keys reuse the first row. */
export async function rememberIdempotency(key: string, route: string, userId: string | null): Promise<"fresh" | "replay"> {
  const sb = supabaseService();
  if (!sb || !key) return "fresh";
  const { error } = await sb.from("idempotency_keys").insert({ key, route, user_id: userId, status: "started" });
  if (error?.code === "23505") return "replay";
  return "fresh";
}
