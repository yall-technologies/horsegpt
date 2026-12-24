// Where a paid sale stands, and what each side can do next. The database enforces it (migration 20261224094000); this only words it.
export type SaleOrder = {
  id: string; seller_id: string; buyer_id: string; amount_cents: number; status: string;
  released_at: string | null; problem_at: string | null; problem_reason: string | null;
};
export type SaleSide = "buyer" | "seller" | "admin";
export type SaleDone = { ok: boolean; message: string } | null;
export type SaleStep = "release" | "problem" | "settle" | "decide";

export function saleSide(order: SaleOrder, me: string): SaleSide {
  if (order.buyer_id === me) return "buyer";
  return order.seller_id === me ? "seller" : "admin";
}

export function saleSteps(order: SaleOrder, side: SaleSide): SaleStep[] {
  if (order.status !== "paid") return [];
  if (order.problem_at) return side === "admin" ? ["decide"] : [];
  if (side === "buyer") return order.released_at ? ["problem"] : ["release", "problem"];
  if (side === "seller") return order.released_at ? ["settle", "problem"] : ["problem"];
  return [];
}

export function saleLine(order: SaleOrder, side: SaleSide): string {
  if (order.status === "settled") return "Settled.";
  if (order.status === "refunded") return "Refunded.";
  if (order.status !== "paid") return "Waiting for payment.";
  if (order.problem_at) return "A problem was reported. Nothing is paid out until HorseGPT decides.";
  if (order.released_at) return side === "seller" ? "The buyer released it. You can settle it." : "Released to the seller.";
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
