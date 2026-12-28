type Fees = { entry_fee_cents: number; office_fee_cents: number };

/** What a member pays to enter a class. The show's office charge is already part of the entry fee, so it is never added. */
export const entryCents = (c: Fees): number => c.entry_fee_cents;

/** The same for an AI to read, worded so it can't add the two up. */
export const entryFees = (c: Fees, money: (cents: number) => string) => ({
  fee: money(entryCents(c)),
  ...(c.office_fee_cents > 0 ? { office_charge_already_in_the_fee: money(c.office_fee_cents) } : {}),
});
