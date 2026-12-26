// Words for semen orders, and which buttons each side may press. Mirrors semen_order_move in the database.
export type OrderSide = "mare" | "stallion";
export type OrderStep = "asked" | "accepted" | "shipped" | "arrived" | "declined" | "cancelled";
export type OrderMove = "accepted" | "declined" | "shipped" | "arrived" | "cancelled" | "container_back";

export const ORDER_WORDS: Record<OrderStep, string> = {
  asked: "Waiting for an answer", accepted: "Accepted, not shipped yet", shipped: "Shipped", arrived: "Arrived", declined: "Turned down", cancelled: "Cancelled",
};
export const KIND_WORDS = { fresh_cooled: "Fresh cooled", frozen: "Frozen" } as const;
export const isOpenOrder = (state: OrderStep) => state === "asked" || state === "accepted" || state === "shipped";

export function movesFor(side: OrderSide, state: OrderStep, containerBack: boolean): OrderMove[] {
  const moves: OrderMove[] = [];
  if (side === "stallion" && state === "asked") moves.push("accepted", "declined");
  if (side === "stallion" && state === "accepted") moves.push("shipped");
  if (state === "shipped") moves.push("arrived");
  if (side === "mare" && (state === "asked" || state === "accepted")) moves.push("cancelled");
  if (side === "stallion" && (state === "shipped" || state === "arrived") && !containerBack) moves.push("container_back");
  return moves;
}
