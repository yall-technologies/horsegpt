/** What the claim screen says after a tap, by the database's answer. */
export const CLAIM_RESULTS: Record<string, { good: boolean; text: string }> = {
  claimed: { good: true, text: "Done. This horse is in your name now." },
  asked: { good: true, text: "Your claim is in. HorseGPT staff will check it, and you'll get a notice when it's decided." },
  held: { good: false, text: "Another member already has this horse in their name. Contact support if that's wrong." },
  failed: { good: false, text: "That didn't go through. Try again." },
};
