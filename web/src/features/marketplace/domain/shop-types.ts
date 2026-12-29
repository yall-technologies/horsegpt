// The shapes of a shop as the database hands them out. Money is whole cents.
export type Shop = {
  id: string; owner_id: string; profile_id: string | null; name: string; about: string | null; logo_path: string | null;
  pickup_note: string | null; how_to_pay: string | null; returns_note: string | null; pickup: boolean; ships: boolean;
  ship_cents: number; free_ship_cents: number | null; open: boolean;
};
export type Variant = { id: string; product_id: string; label: string; price_cents: number; stock: number | null; sku: string | null; place: number; gone: boolean };
export type Product = {
  id: string; shop_id: string; title: string; body: string | null; category: string | null; photos: { path: string }[];
  options_name: string | null; status: "draft" | "live" | "gone"; shop_variants: Variant[];
};
export type FoundProduct = {
  id: string; shop_id: string; shop_name: string; title: string; category: string | null; photo_path: string | null;
  low_cents: number; high_cents: number; sold_out: boolean; ships: boolean; total: number;
};
export type OrderStatus = "waiting_parent" | "new" | "ready" | "sent" | "done" | "cancelled";
export type OrderLine = { title: string; qty: number; price_cents: number; product_id: string | null; variant_id: string | null };
export type ShopOrder = {
  id: string; number: number; shop_id: string; shop_name: string; kind: "online" | "booth"; status: OrderStatus; paid: boolean;
  pay_how: "direct" | "card" | "cash" | "check" | "other"; buyer: string | null; pickup: boolean; ship_to: string | null;
  carrier: string | null; tracking: string | null; note: string | null; items_cents: number; off_cents: number; ship_cents: number;
  total_cents: number; deal_id: string | null; deal_problem: boolean; sold_at: string; lines: OrderLine[];
};
export type ShopCode = { id: string; code: string; percent_off: number | null; cents_off: number | null; ends_at: string | null; uses_max: number | null; uses: number; off: boolean };
export type ShopNumbers = { online_cents: number; booth_cents: number; orders: number; to_do: number; best: { title: string; qty: number }[] };
