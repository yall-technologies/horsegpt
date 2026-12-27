import "server-only";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";
import { closeStoppedSales } from "./close-stopped-sales";
import { stripeReady } from "./stripe-ready";

const UNAUTHORIZED = 401;
const NOT_READY = 503;
const NOT_DONE = 502;

/**
 * GET /api/cron/seller-pages, called on a timer: closes the card pages of sellers who can't be paid any more, whatever the
 * reason. Some reasons tell nobody (a parent's link ends, a birthday, an event changes hands), so this looks for itself.
 */
export async function sellerPagesCronGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ error: "Not allowed" }, { status: UNAUTHORIZED });
  const svc = supabaseService();
  if (!svc || !stripeReady()) return Response.json({ error: "Not set up" }, { status: NOT_READY });
  try {
    return Response.json({ closed: await closeStoppedSales(svc) });
  } catch (e) {
    console.error("seller.pages_cron", e instanceof Error ? e.message : e);
    return Response.json({ error: "Some card pages are still open" }, { status: NOT_DONE });
  }
}
