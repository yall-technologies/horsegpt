/** What the claim screen says after a tap, by the database's answer. */
export const CLAIM_RESULTS: Record<string, { good: boolean; text: string }> = {
  claimed: { good: true, text: "Done. This horse is in your name now." },
  asked: { good: true, text: "Your claim is in. HorseGPT staff will check it, and you'll get a notice when it's decided." },
  held: { good: false, text: "Another member already has this horse in their name. Contact support if that's wrong." },
  full: { good: false, text: "That's all your claims for today. Staff check each one by hand. Claim this horse again tomorrow." },
  failed: { good: false, text: "That didn't go through. Try again." },
};
