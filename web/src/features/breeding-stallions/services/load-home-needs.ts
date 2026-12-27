import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { homeNeeds, type Need } from "../domain/home-needs";
import { appSettings } from "@/lib/breeding/settings";
import { amMinor } from "./am-minor";
import { loadOffspringDeadlines } from "./load-offspring-deadlines";
import { linkedChildren } from "./linked-children";
import { loadMyStallions } from "@/lib/data/my-stallions";
import { loadOrders } from "./load-orders";
import { LIST_SHOWN } from "../domain/list-sizes";

/** Used only when the Admin setting can't be read. */
const SOON_DAYS = 30;
type Sent = { breeding_id: string; breedings: { created_by: string; mare_name: string | null } | null };

/** Requests, contracts and orders waiting on me. `failed` is true when any of them couldn't be read. */
export async function loadHomeNeeds(today: string): Promise<{ needs: Need[]; failed: boolean }> {
  const sb = await supabaseServer();
  const [stallions, orders, sent, children, who, deadlines, settings, minor] = await Promise.all([
    loadMyStallions(), loadOrders(),
    loadRows<Sent>(sb.from("breeding_contracts").select("breeding_id,breedings!inner(created_by,mare_name)").eq("state", "sent").order("sent_at").limit(LIST_SHOWN)),
    linkedChildren(), sb.auth.getUser(), loadOffspringDeadlines(), appSettings(), amMinor(),
  ]);
  // Only the person who asked signs for the mare, or their linked parent when they are under 18.
  const signers = new Set([...(minor ? [] : [who.data.user?.id]), ...children.people]);
  return {
    needs: homeNeeds({
      waiting: stallions.rows.reduce((n, s) => n + s.waiting, 0), orders: orders.rows, today, deadlines: deadlines.rows, soonDays: settings.number("incentive_soon_days", SOON_DAYS),
      toSign: sent.rows.flatMap((c) => (c.breedings && signers.has(c.breedings.created_by) ? [{ breeding_id: c.breeding_id, mare_name: c.breedings.mare_name }] : [])),
    }),
    failed: [stallions, orders, sent, deadlines].some((r) => r.state === "error"),
  };
}
