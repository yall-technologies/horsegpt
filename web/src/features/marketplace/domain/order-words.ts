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

const PAY_WORDS: Record<ShopOrder["pay_how"], string> = { direct: "Paid straight to the shop", card: "Card", cash: "Cash", check: "Check", other: "Another way" };
/** A sale rung up another way is paid for. The same word on an unpaid order means it went on a house account. */
export const onAccount = (o: Pick<ShopOrder, "pay_how" | "paid">): boolean => o.pay_how === "other" && !o.paid;
export const payWords = (o: Pick<ShopOrder, "pay_how" | "paid">): string => (onAccount(o) ? "On a house account" : PAY_WORDS[o.pay_how]);
/** Sales tax isn't on its own line in the list, so it is what is left of the total. */
export const taxIn = (o: Pick<ShopOrder, "total_cents" | "items_cents" | "off_cents" | "ship_cents">): number => o.total_cents - (o.items_cents - o.off_cents + o.ship_cents);
