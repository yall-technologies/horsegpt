import "server-only";
import { supabaseService } from "@core/supabase/service";

/** Records an Idempotency-Key for payment, cart and payout routes. Duplicate keys reuse the first row. */
export async function rememberIdempotency(key: string, route: string, userId: string | null): Promise<"fresh" | "replay"> {
  const sb = supabaseService();
  if (!sb || !key) return "fresh";
  const { error } = await sb.from("idempotency_keys").insert({ key, route, user_id: userId, status: "started" });
  if (error?.code === "23505") return "replay";
  if (error) console.error("idempotency: a key could not be saved", route, error.message);
  return "fresh";
}

/** The work behind a key failed before anything was saved, so the same key may try again. */
async function forgetIdempotency(key: string): Promise<void> {
  await supabaseService()?.from("idempotency_keys").delete().eq("key", key);
}

type Once = { key: string; route: string; userId: string };

/** Runs the work once for a key. A repeat gets `replay`; work that failed lets the same key try again. */
export async function once({ key, route, userId }: Once, replay: () => Response | Promise<Response>, work: () => Promise<Response>): Promise<Response> {
  if ((await rememberIdempotency(key, route, userId)) === "replay") return replay();
  try {
    const res = await work();
    if (!res.ok) await forgetIdempotency(key);
    return res;
  } catch (e) {
    await forgetIdempotency(key);
    throw e;
  }
}
