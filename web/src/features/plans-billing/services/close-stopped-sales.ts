import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { closeSellerPage } from "./close-seller-page";

type Svc = NonNullable<ReturnType<typeof supabaseService>>;
type OpenPage = { id: string; session_id: string };

const LIST = 50;
const AT_ONCE = 5;
const STOP_AFTER_MS = 40_000;

/**
 * Closes every open card page whose seller can't be paid any more, however many there are, and answers how many it closed.
 * Each page is tried once, so one that won't close never keeps the others open or makes this go on for ever. Anything
 * still open at the end is an error, and the next try finds it again.
 */
export async function closeStoppedSales(svc: Svc): Promise<number> {
  const tried: string[] = [], stopAt = Date.now() + STOP_AFTER_MS;
  let closed = 0, failed: unknown = null;
  for (;;) {
    const { data, error } = await svc.rpc("svc_seller_charges_to_close", { p_most: LIST, p_skip: tried });
    if (error) throw new Error(`seller pages to close: ${error.message}`);
    const pages = (data ?? []) as OpenPage[];
    if (!pages.length) break;
    for (let i = 0; i < pages.length; i += AT_ONCE) {
      if (Date.now() > stopAt) throw new Error("seller pages to close: out of time, some are still open");
      const some = pages.slice(i, i + AT_ONCE);
      for (const one of await Promise.allSettled(some.map((c) => closeSellerPage(svc, c.id, c.session_id)))) {
        if (one.status === "rejected") failed = one.reason;
        else if (one.value) closed += 1;
      }
      tried.push(...some.map((c) => c.id));
    }
  }
  if (failed) throw failed;
  return closed;
}
