import "server-only";
import { readRows } from "../data/call";
import type { Deal } from "../domain/deal-state";

/** The member's deals, one deal, or (staff) the open problems. */
export const readDeals = (order: string | null = null, cases = false) => readRows<Deal>("market_deals_list", { p_order: order, p_cases: cases });
