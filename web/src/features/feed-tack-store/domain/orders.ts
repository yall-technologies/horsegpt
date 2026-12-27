import type { ShopOrder } from "@features/marketplace";
import type { OrderExtra } from "./types";

/** Still something to do for the store. */
export const isOpen = (o: Pick<ShopOrder, "kind" | "status">): boolean => o.kind === "online" && ["new", "ready", "sent"].includes(o.status);
/** A delivery the store drives itself, not a parcel. */
export const isDelivery = (x: OrderExtra | undefined): boolean => Boolean(x?.zone_id);
