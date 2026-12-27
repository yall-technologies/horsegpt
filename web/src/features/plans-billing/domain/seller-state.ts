// What Stripe says about a seller's account, turned into the few answers the app needs. Pure: tested in tests/unit/seller-state.test.mjs.
const SECONDS_TO_MS = 1000;

export type SellerState = "none" | "started" | "needs" | "checking" | "ready" | "blocked";
export type StripeAccount = {
  id: string; charges_enabled?: boolean; payouts_enabled?: boolean; details_submitted?: boolean;
  capabilities?: Record<string, string>; metadata?: Record<string, string>;
  requirements?: { currently_due?: string[] | null; past_due?: string[] | null; current_deadline?: number | null; disabled_reason?: string | null } | null;
};
export type SellerStatus = { state: SellerState; needs: string[]; due: string | null; reason: string | null };

/** Cleared means every one of these at once: charges, payouts and both abilities we asked for. Anything unclear is not cleared. */
export function sellerStatus(a: StripeAccount): SellerStatus {
  const r = a.requirements ?? {};
  const needs = [...new Set([...(r.past_due ?? []), ...(r.currently_due ?? [])])];
  const reason = r.disabled_reason ?? null;
  const due = needs.length && r.current_deadline ? new Date(r.current_deadline * SECONDS_TO_MS).toISOString() : null;
  const cleared = a.charges_enabled === true && a.payouts_enabled === true && a.capabilities?.card_payments === "active" && a.capabilities?.transfers === "active";
  const state: SellerState = reason?.startsWith("rejected.") ? "blocked"
    : cleared && !reason ? "ready"
    : !a.details_submitted ? "started"
    : needs.length ? "needs"
    : "checking";
  return { state, needs: state === "blocked" ? [] : needs, due, reason };
}

/** What a new account is opened with. Stripe collects the details and shows the seller its own small dashboard. */
export const newSeller = (row: string, by: string, country: string) => ({
  country,
  controller: { fees: { payer: "application" }, losses: { payments: "application" }, stripe_dashboard: { type: "express" } },
  capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
  metadata: { app: "horsegpt", pay_account: row, opened_by: by },
});

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** The row the account was opened for and who opened it, from the note only our server can leave at Stripe. */
export function noteOf(a: StripeAccount): { row: string; by: string } | null {
  const { app, pay_account: row = "", opened_by: by = "" } = a.metadata ?? {};
  return app === "horsegpt" && UUID.test(row) && UUID.test(by) ? { row, by } : null;
}

const NEED_WORDS: [RegExp, string][] = [
  [/external_account/, "The bank account your money goes to"],
  [/verification|document/, "A photo of your ID or a paper that proves your details"],
  [/ssn|id_number|tax_id/, "Your Social Security or tax number"],
  [/address/, "Your address"],
  [/\.dob/, "Your date of birth"],
  [/tos_acceptance/, "Your yes to Stripe's terms"],
  [/^business_/, "What you sell, and your website if you have one"],
  [/^company|owners|directors|executives|representative/, "Details about your business"],
  [/name|email|phone/, "Your name, email and phone"],
];
/** What Stripe still needs, in plain words, each said once. */
export const needWords = (needs: string[]) => [...new Set(needs.map((n) => NEED_WORDS.find(([re]) => re.test(n))?.[1] ?? "One more detail Stripe will ask for"))];

/** The message for a problem code in the address of the seller's page. */
export const SELLER_PROBLEMS: Record<string, string> = {
  off: "Card payments for sellers aren't open yet.",
  parent: "A parent or guardian does this step from their own account.",
  adults: "A parent or guardian sells from their own account.",
  not_yours: "Only a linked parent or guardian can do this.",
  limit: "You've opened this many times today. Try again tomorrow.",
  other: "Another parent or guardian set this up, so only they can go on with it.",
  closed: "Stripe has closed this account, so the sign-up can't be opened.",
  failed: "Stripe's sign-up didn't open. Try again in a minute.",
};
const CODES: [RegExp, keyof typeof SELLER_PROBLEMS][] = [
  [/HG_OFF/, "off"], [/HG_PARENT_DOES/, "parent"], [/HG_ADULTS_ONLY/, "adults"], [/HG_NOT_PARENT/, "not_yours"], [/HG_OTHER_PERSON/, "other"], [/HG_RATE_LIMIT/, "limit"], [/HG_BLOCKED_BY_STRIPE/, "closed"],
];
export const sellerProblem = (message: string) => CODES.find(([re]) => re.test(message))?.[1] ?? "failed";
