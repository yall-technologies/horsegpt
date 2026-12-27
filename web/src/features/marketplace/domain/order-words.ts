import type { ShopOrder } from "./shop-types.ts";

/** An order's state in plain words, for the buyer or for the shop. */
export function orderState(o: Pick<ShopOrder, "status" | "kind">, side: "buyer" | "shop"): string {
  if (o.status === "cancelled") return "Called off";
  if (o.kind === "booth") return "Sold at the booth";
  if (o.status === "waiting_parent") return "Waiting for a parent to say yes";
  if (o.status === "new") return side === "shop" ? "New. Get it ready" : "Sent to the shop";
  if (o.status === "ready") return "Ready to pick up";
  if (o.status === "sent") return "On its way";
  return "Finished";
}

export const PAY_WORDS: Record<ShopOrder["pay_how"], string> = { direct: "Paid straight to the shop", card: "Card", cash: "Cash", check: "Check", other: "On a house account" };
