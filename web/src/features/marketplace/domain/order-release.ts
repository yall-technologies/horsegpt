// Where a paid sale stands, and what each side can do next. The database enforces it (migration 20261224133000); this only words it.
export type SaleOrder = {
  id: string; seller_id: string; buyer_id: string; amount_cents: number; status: string;
  released_at: string | null; problem_at: string | null; problem_reason: string | null;
};
export type SaleSide = "buyer" | "seller" | "admin";
export type SaleDone = { ok: boolean; message: string } | null;
export type SaleStep = "release" | "problem" | "settle" | "decide";
/** The steps that are buttons on the sale itself. Problems and decisions have their own forms. */
export type PayStep = Extract<SaleStep, "release" | "settle">;
export const isPayStep = (s: SaleStep): s is PayStep => s === "release" || s === "settle";

export function saleSide(order: SaleOrder, me: string): SaleSide {
  if (order.buyer_id === me) return "buyer";
  return order.seller_id === me ? "seller" : "admin";
}

/** The two steps Admin can switch: sale_needs_buyer_release and sale_problem_freezes. */
export type SaleRules = { needsRelease: boolean; problemFreezes: boolean };
export const STRICT_RULES: SaleRules = { needsRelease: true, problemFreezes: true };

export function saleSteps(order: SaleOrder, side: SaleSide, rules: SaleRules): SaleStep[] {
  if (order.status !== "paid") return [];
  if (order.problem_at && rules.problemFreezes) return side === "admin" ? ["decide"] : [];
  const report: SaleStep[] = order.problem_at ? [] : ["problem"];
  if (side === "buyer") return order.released_at || !rules.needsRelease ? report : ["release", ...report];
  if (side === "seller") return order.released_at || !rules.needsRelease ? ["settle", ...report] : report;
  return order.problem_at ? ["decide"] : [];
}

export function saleLine(order: SaleOrder, side: SaleSide, rules: SaleRules): string {
  if (order.status === "settled") return "Settled.";
  if (order.status === "refunded") return "Refunded.";
  if (order.status !== "paid") return "Waiting for payment.";
  if (order.problem_at && rules.problemFreezes) return "A problem was reported. Nothing is paid out until HorseGPT decides.";
  if (order.released_at) return side === "seller" ? "The buyer released it. You can settle it." : "Released to the seller.";
  if (!rules.needsRelease) return side === "seller" ? "It's paid. You can settle it." : "Paid. The seller can settle it now.";
  return side === "buyer"
    ? "Release it once you have the horse and are happy with the vet check and any trial."
    : "Waiting for the buyer to release it.";
}

const REASONS: Readonly<Record<string, string>> = {
  HG_NOT_RELEASED: "The buyer hasn't released this sale yet.",
  HG_FROZEN: "A problem is open on this sale, so it's on hold until HorseGPT decides.",
  HG_NOT_PAID: "This order isn't paid, or it's already finished.",
  HG_NOT_FOUND: "That sale wasn't found.",
  HG_BUYER_ONLY: "Only the buyer can release the sale.",
  HG_REASON: "Write what happened, in up to 1,000 characters.",
  HG_OWN_ORDER: "Another admin has to decide your own sale.",
};

export function saleRefusal(raw: string | undefined): string | null {
  const code = Object.keys(REASONS).find((key) => raw?.startsWith(key));
  return code ? REASONS[code]! : null;
}
