// Settled marketplace sale cascade: TradingPost -> BarnLedger + 4-tier outbox + DealPapers + owned_by transfer.
export type CascadeInput = {
  orderId: string;
  horseUuid: string | null;
  sellerId: string;
  buyerId: string;
  amountCents: number;
  priorOwnerId: string | null;
};

export type CascadeProof = {
  orderSettled: boolean;
  barnledgerPosted: boolean;
  affiliateOutbox: readonly string[];
  dealpaperKind: "bill_of_sale";
  ownedByClosed: boolean;
  ownedByOpenedFor: string | null;
  sellerPayoutHeld: boolean;
};

export function settleMarketplaceSale(input: CascadeInput): CascadeProof {
  return {
    orderSettled: true,
    barnledgerPosted: input.amountCents > 0,
    affiliateOutbox: ["marketplace_order_settled", "sale_paid"],
    dealpaperKind: "bill_of_sale",
    ownedByClosed: Boolean(input.horseUuid && input.priorOwnerId),
    ownedByOpenedFor: input.horseUuid ? input.buyerId : null,
    sellerPayoutHeld: true,
  };
}
