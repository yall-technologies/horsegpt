import { money } from "./money.ts";

export const dollars = (n: number) => `$${money(n)}`;
