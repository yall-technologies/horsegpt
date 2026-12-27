// What a feed and tack store keeps, as the database hands it out. Money is whole cents.
export type Setup = { shop_id: string; tax_percent: number | string; terms_days: number | null; statement_day: number | null; receipt_note: string | null };
export type Item = { product_id: string; taxable: boolean; vendor: string | null; cost_cents: number | null; low_at: number | null };
export type Place = { id: string; name: string; gone: boolean };
export type PlaceStock = { place_id: string; variant_id: string; qty: number };
export type Zone = { id: string; name: string; fee_cents: number; min_cents: number; days: number[]; gone: boolean };
export type AccountRow = { id: string; name: string; member: string | null; phone: string | null; owed_cents: number; not_billed_cents: number; limit_cents: number | null; late: boolean; over: boolean; exempt: boolean; closed: boolean };
export type Account = {
  id: string; shop_id: string; member_id: string | null; tied_to: string | null; name: string; email: string | null; phone: string | null; address: string | null; limit_cents: number | null;
  terms_days: number | null; exempt_reason: string | null; exempt_form: string | null; exempt_until: string | null; note: string | null; closed_at: string | null;
};
export type Entry = {
  id: string; kind: "charge" | "payment" | "credit"; cents: number; used_cents: number; what: string; on_day: string; paid_how: string | null;
  over_limit: boolean; voided: boolean; billed: boolean; items: string | null;
};
export type Statement = { id: string; number: string | null; status: string; issued_on: string | null; due_on: string | null; total_cents: number; owed_cents: number; lines: { what: string; cents: number }[] };
export type Special = {
  id: string; account_id: string | null; buyer: string; phone: string | null; what: string; qty: number; price_cents: number; taxable: boolean; deposit_cents: number;
  deposit_how: string | null; deposit_back: boolean; vendor: string | null; due_on: string | null; note: string | null; status: "ordered" | "arrived" | "done" | "cancelled"; created_at: string;
};
export type MySpecial = Pick<Special, "id" | "what" | "qty" | "status" | "due_on" | "price_cents" | "deposit_cents">;
export type ToDeliver = { order_id: string; number: number; buyer: string | null; ship_to: string | null; deliver_on: string | null; zone: string; items: string | null; note: string | null };
export type Stop = {
  id: string; order_id: string; number: number; place: number; buyer: string | null; ship_to: string | null; lat: number | null; lng: number | null; items: string | null; order_note: string | null;
  status: string; on_account: boolean; paid: boolean; total_cents: number; done_at: string | null; proof_path: string | null; note: string | null; missed: string | null;
};
export type Repeat = {
  id: string; shop_id: string; name: string; lines: { variant: string; qty: number }[]; every_days: number; next_on: string; auto: boolean; max_cents: number | null; zone_id: string | null;
  ship_to: string | null; on_account: boolean; paused: boolean; problem: string | null;
};
export type StoreMember = { user_id: string; name: string; account_id: string | null; since: string; total: number };
export type MyAccount = { account_id: string; name: string; owed_cents: number; limit_cents: number | null; exempt: boolean; closed: boolean };
export type Numbers = { sales: number; taken_cents: number; account_cents: number; tax_cents: number; taxfree_cents: number; owed_cents: number; reasons: { reason: string; cents: number }[] };
/** What the shop's own order list leaves out. */
export type OrderExtra = { id: string; account_id: string | null; zone_id: string | null; deliver_on: string | null; deposit_cents: number; exempt_reason: string | null };
/** One size of one product, as a store or a member picks it. */
export type Size = { variant: string; product: string; title: string; price_cents: number; stock: number | null };
export type Quote = { items_cents: number; off_cents: number; ship_cents: number; tax_cents: number; total_cents: number; exempt_reason: string | null };
