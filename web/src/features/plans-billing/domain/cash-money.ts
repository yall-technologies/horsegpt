// Dollars people type, and how a bill is split. Cents are whole numbers all the way through.
import { money, parseCents } from "../../../../lib/invoices.ts";

const CENTS = 100;
export { money, parseCents as centsOf };

export const dollarsOf = (cents: number) => (cents / CENTS).toFixed(2);

/** One person's even share. Cents that don't divide stay with whoever is asking, so nobody is asked for more than the others. */
export const evenShare = (total: number, people: number, withMe: boolean) => {
  const heads = people + (withMe ? 1 : 0);
  return heads > 0 ? Math.floor(total / heads) : 0;
};
