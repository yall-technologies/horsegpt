import "server-only";
import { after } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { closeStoppedSales } from "./close-stopped-sales";
import { stripeReady } from "./stripe-ready";

/**
 * For whoever stops a member (an account put on hold or closed): closes the card pages of every seller that stopped, a child's
 * included, once the answer is on its way. What it misses, the timer closes (/api/cron/seller-pages).
 */
export function closeStoppedSalesSoon(): void {
  after(async () => {
    const svc = supabaseService();
    if (!svc || !stripeReady()) return;
    try { await closeStoppedSales(svc); } catch (e) { console.error("seller.stopped", e instanceof Error ? e.message : e); }
  });
}
