// Settled marketplace sale cascade contract, checked against the real SQL RPC.
export type CascadeSqlContract = {
  authCheck: boolean;
  idempotent: boolean;
  ledgerPost: boolean;
  barnledger: boolean;
  affiliateOutbox: boolean;
  billOfSale: boolean;
  ownedByTransfer: boolean;
};

export function settleMarketplaceSale(sql: string): CascadeSqlContract {
  return {
    authCheck: sql.includes("auth.uid()") && sql.includes("service_role") && sql.includes("HG_FORBIDDEN"),
    idempotent: sql.includes("o.status = 'settled'") && sql.includes("idempotent"),
    ledgerPost: sql.includes("lane4_post_ledger") && sql.includes("cash:buyer") && sql.includes("payable:seller"),
    barnledger: sql.includes("barnledger_entries") && sql.includes("source_order_id"),
    affiliateOutbox: sql.includes("marketplace_order_settled") && sql.includes("sale_paid"),
    billOfSale: sql.includes("bill_of_sale"),
    ownedByTransfer: sql.includes("owned_by") && sql.includes("valid_to") && sql.includes("is_active = false"),
  };
}

export function cascadeSqlReady(sql: string): boolean {
  const c = settleMarketplaceSale(sql);
  return c.authCheck && c.idempotent && c.ledgerPost && c.barnledger && c.affiliateOutbox && c.billOfSale && c.ownedByTransfer;
}
