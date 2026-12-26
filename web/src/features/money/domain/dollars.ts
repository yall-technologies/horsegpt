import { CENTS } from "../config/money-limits";
const FMT = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
/** 120050 -> "$1,200.50", -500 -> "-$5.00". */
export const dollars = (cents: number) => FMT.format(cents / CENTS);
