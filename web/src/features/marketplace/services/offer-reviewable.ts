import "server-only";
import { liveNumbers } from "@core/policy/live";
import { readRows } from "../data/call";

type Deal = { listing_id: string | null; title: string; side: string; other_id: string; status: string; created_at: string; done_at: string | null; reviewed: boolean };
const DAY = 86_400_000;

/** The ads a buyer can still review this seller about: a finished deal, recent enough, not reviewed yet. */
export async function dealsToReview(sellerId: string): Promise<{ id: string; title: string }[]> {
  const { rows } = await readRows<Deal>("market_deals_list", { p_order: null, p_cases: false });
  if (!rows.length) return [];
  const { deal_review_days: days } = await liveNumbers(["deal_review_days"]);
  const since = Date.now() - days * DAY;
  const done = rows.filter((d) => {
    const at = d.done_at ?? (d.status === "settled" ? d.created_at : null);
    return d.side === "buyer" && d.other_id === sellerId && d.listing_id && !d.reviewed && at && Date.parse(at) > since;
  });
  return [...new Map(done.map((d) => [d.listing_id as string, { id: d.listing_id as string, title: d.title }])).values()];
}
