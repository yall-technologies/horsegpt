import type { ShopOrder } from "@features/marketplace";
import type { OrderExtra } from "./types";

/** Still something to do for the store. */
export const isOpen = (o: Pick<ShopOrder, "kind" | "status">): boolean => o.kind === "online" && ["new", "ready", "sent"].includes(o.status);
/** Sales tax isn't on the shop's own order list, so it is what is left of the total. */
export const taxIn = (o: Pick<ShopOrder, "total_cents" | "items_cents" | "off_cents" | "ship_cents">): number => o.total_cents - (o.items_cents - o.off_cents + o.ship_cents);
/** A delivery the store drives itself, not a parcel. */
export const isDelivery = (x: OrderExtra | undefined): boolean => Boolean(x?.zone_id);
