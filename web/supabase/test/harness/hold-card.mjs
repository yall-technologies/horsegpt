// What the server does before a member's first bid in a sale: records the hold Stripe made on their card (it never charges).
import { randomUUID } from "node:crypto";

/** Run as the owner; the caller switches back to the bidder. */
export async function holdCard(db, bidder, lotId) {
  await db.query(`select horsegpt.svc_auction_hold_save($1, l.auction_id, $2, 10000) from horsegpt.auction_lots l where l.id = $3`,
    [bidder, `pi_test_${randomUUID().replaceAll("-", "")}`, lotId]);
}
