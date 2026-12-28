import { priceText } from "@/lib/booking-core";

export type OfferShape = { kind: string; percent_off: number | null; amount_cents: number | null };
export const OFFER_KINDS = [{ code: "percent", name: "Percent off" }, { code: "amount", name: "Dollars off" }, { code: "free", name: "Something free" }] as const;

/** The big words on an offer: "10% off", "$25 off" or "Free". */
export function offerValue(o: OfferShape): string {
  if (o.kind === "percent") return `${o.percent_off}% off`;
  return o.kind === "amount" ? `${priceText(o.amount_cents)} off` : "Free";
}

export type OfferState = { status: string; starts_on: string; ends_on: string | null };
/** Where an offer stands today, in one or two words. */
export function offerState(o: OfferState, today: string): "Running" | "Paused" | "Ended" | "Starts later" {
  if (o.status === "ended" || (o.ends_on !== null && o.ends_on < today)) return "Ended";
  if (o.status === "paused") return "Paused";
  return o.starts_on > today ? "Starts later" : "Running";
}
