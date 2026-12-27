import "server-only";
import type { ReactNode } from "react";
import { getTz } from "@core/config/tz";
import { choices } from "@core/forms/show";
import { liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { todayIn } from "@/lib/care-dates";
import { shopProducts } from "@features/marketplace/server";
import { accountFacts, accountRows, items as itemRows, myStore, places, type Store } from "../data/store";
import { exemptOn } from "../domain/tax";
import type { TillSetup } from "../domain/till";
import { CounterFrame, NotLoaded } from "./counter-frame";
import { Register } from "./register";

const Booth = ({ sub = "Sell at your booth, with or without signal.", children }: { sub?: string; children: ReactNode }) => (
  <div className="mx-auto grid w-full min-w-0 max-w-[900px] content-start gap-4">
    <div className="no-print"><PageHeader title="Booth sales" sub={sub} action={<ButtonLink href="/shop/manage">My shop</ButtonLink>} /></div>
    {children}
  </div>
);

async function tillSetup({ shop, setup }: Store): Promise<{ till: TillSetup | null; failed: boolean }> {
  if (!setup) return { till: null, failed: false };
  const charge = await readLiveFlag("store_house_accounts");
  const [rows, facts, at, reasons, tz] = await Promise.all([accountRows(shop.id), accountFacts(shop.id), places(shop.id), liveText("store_exempt_reasons"), getTz()]);
  const owed = new Map(rows.rows.map((r) => [r.id, r])), today = todayIn(tz);
  const accounts = !charge ? [] : facts.rows.filter((a) => !a.closed_at).map((a) => ({ id: a.id, name: a.name, exempt: exemptOn(a, today), owed: Number(owed.get(a.id)?.owed_cents ?? 0), limit: a.limit_cents === null ? null : Number(a.limit_cents) }));
  return { failed: rows.failed || facts.failed || at.failed, till: { shopName: shop.name, percent: setup.tax_percent, note: setup.receipt_note, accounts, places: at.rows.map(({ id, name }) => ({ id, name })), reasons: choices(reasons) } };
}

/** The one register. A shop that never set up CounterTop sells with it just as before. */
export async function RegisterPage() {
  const [booth, on] = await Promise.all([readLiveFlag("market_booth"), readLiveFlag("app_countertop")]);
  if (!booth) return <Booth><EmptyState icon="farm" title="Booth sales aren't switched on right now" action={{ label: "Go to the marketplace", href: "/market" }} /></Booth>;
  const { store, failed, userId } = await myStore();
  if (!userId) return <Booth><EmptyState icon="farm" title="Sign in to use the booth" action={{ label: "Sign in", href: "/signin" }} /></Booth>;
  if (failed) return <Booth><NotLoaded what="Your shop" /></Booth>;
  if (!store) return <Booth><EmptyState icon="farm" title="Open a shop first" body="The booth sells what's in your shop." action={{ label: "Open a shop", href: "/shop/manage" }} /></Booth>;
  const products = await shopProducts(store.shop.id);
  const [facts, { till, failed: part }] = await Promise.all([itemRows(on && store.setup ? products.rows.map((p) => p.id) : []), on ? tillSetup(store) : { till: null, failed: false }]);
  const taxed = new Map(facts.rows.map((i) => [i.product_id, i.taxable]));
  const items = products.rows.flatMap((p) => p.shop_variants.map((v) => ({
    variant: v.id, title: v.label ? `${p.title} (${v.label})` : p.title, price_cents: v.price_cents, stock: v.stock, sku: v.sku, ...(till ? { taxed: taxed.get(p.id) ?? true } : {}),
  })));
  const body = products.failed || facts.failed || part ? <NotLoaded what="Your products and prices" />
    : !items.length ? <EmptyState icon="farm" title="Nothing to sell yet" body="Put a product on sale in your shop and it shows here." action={{ label: "Go to my shop", href: "/shop/manage" }} />
    : <Register shop={store.shop.id} name={store.shop.name} items={items} setup={till} />;
  return till ? <CounterFrame tab="sell" title="Register" sub={store.shop.name}>{body}</CounterFrame> : <Booth sub={store.shop.name}>{body}</Booth>;
}
