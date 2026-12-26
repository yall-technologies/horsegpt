const DOLLAR = 100;
const cents = (m: string) => Number(/(\d+) cents/.exec(m)?.[1] ?? 0) / DOLLAR;

/** The database's refusal in plain words. */
export function refundRefused(message: string): string {
  if (message.includes("HG_OVER_LIMIT")) return `Your refund limit is $${cents(message).toFixed(2)}. Ask the Owner to do this one.`;
  if (message.includes("HG_BAD_AMOUNT")) return `You can give back up to $${cents(message).toFixed(2)} on this payment.`;
  if (message.includes("HG_FULL_ONLY")) return "This one can only be given back in full.";
  if (message.includes("HG_NOT_REFUNDABLE")) return "This payment can't be refunded here. It may already be refunded.";
  if (message.includes("HG_REFUNDS_OFF")) return "Refunds are switched off in Admin.";
  if (message.includes("HG_REASON_REQUIRED")) return "Write a longer reason.";
  return "The refund didn't start, and nothing was sent back. Try again.";
}
