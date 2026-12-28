import { priceText } from "@/lib/booking-core";

/** Money owed or charged. Nothing owed reads "$0", never "Free". */
export const moneyText = (cents: number): string => (cents === 0 ? "$0" : priceText(cents) ?? "$0");

const CENTS = 100;
/** Cents as the dollars typed in a box. */
export const dollarsOf = (cents: number | null | undefined): number | null => (cents == null ? null : cents / CENTS);
