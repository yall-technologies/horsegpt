import "server-only";

// The licensed company that holds members' money and moves it. HorseGPT never holds any, so every balance and every payment
// answer comes from here. Connecting one means returning it from cashPartner(); the screens and the database don't change.
export type PartnerAnswer = { paid: true; ref: string } | { paid: false; why: string };
export type CashPartner = {
  /** What the partner says this account holds, in cents. */
  balance: (account: string) => Promise<number>;
  /** Moves money. `id` is the same on every retry, so the partner can't pay twice. Throws when no answer came back. */
  pay: (p: { id: string; from: string; to: string; cents: number }) => Promise<PartnerAnswer>;
};

/** None is connected yet, so nothing can be sent and no balance is shown. */
export function cashPartner(): CashPartner | null {
  return null;
}
