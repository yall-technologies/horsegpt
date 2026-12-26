import { priceText } from "@/lib/booking-core";
import type { PublicOffer } from "./public-site";

/** The big words on an offer: "10% off", "$25 off" or "Free". */
export function offerWords(o: PublicOffer): string {
  if (o.kind === "percent") return `${o.percent_off}% off`;
  return o.kind === "amount" ? `${priceText(o.amount_cents)} off` : "Free";
}
