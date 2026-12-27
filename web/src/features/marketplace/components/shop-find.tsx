import "server-only";
import Link from "next/link";
import { Button, EmptyState } from "@core/ui";
import { readLiveFlag } from "@core/policy/live-flag";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Failed } from "@/components/market/bits";
import { categories, findProducts, findShops } from "../data/shop-read";
import { TEXT } from "../domain/form";
import { Box, linkClass, Section } from "./section";
import { ShopCards, ShopFrame, ShopsOff } from "./shop-bits";

type Query = { q?: string; category?: string; ships?: string; page?: string };

export async function ShopFindPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (!(await readLiveFlag("market_shops"))) return <ShopsOff />;
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().slice(0, TEXT.line);
  const category = String(sp.category ?? "").slice(0, TEXT.short);
  const ships = sp.ships === "1";
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const [found, shops, cats] = await Promise.all([findProducts({ q, category, ships, page }), findShops(q), categories()]);
  const to = (n: number) => `/shop?${new URLSearchParams({ q, category, ...(ships ? { ships: "1" } : {}), page: String(n) })}`;
  return (
    <ShopFrame title="Shops" sub="Tack, feed, gear and more from members' and businesses' shops.">
      <form action="/shop" method="get" role="search" aria-label="Find in shops" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-2">
        <Field label="Search" htmlFor="shop-q"><TextInput id="shop-q" name="q" type="search" defaultValue={q} maxLength={TEXT.line} /></Field>
        <Field label="Category" htmlFor="shop-category">
          <Select id="shop-category" name="category" defaultValue={category}>
            <option value="">Everything</option>
            {cats.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="ships" value="1" defaultChecked={ships} className="h-6 w-6 accent-teal" />Only shops that ship</label>
        <Button type="submit" variant="primary" icon="search">Search</Button>
      </form>
      {shops.length > 0 && (
        <Section id="shops" title="Shops">
          <ul className="grid gap-2" aria-label="Shops">
            {shops.map((s) => <li key={s.id}><Box><Link href={`/shop/${s.id}`} className={`${linkClass} long-text`}>{s.name}</Link>{s.about && <p className="line-clamp-2 text-[15px] text-muted long-text">{s.about}</p>}</Box></li>)}
          </ul>
        </Section>
      )}
      <Section id="products" title="Products">
        <div aria-live="polite">
          {found.failed ? <Failed what="the shops" href="/shop" />
            : !found.rows.length ? <EmptyState icon="search" title="Nothing found" body="Try another word or category." action={{ label: "See everything", href: "/shop" }} />
            : <ShopCards label="Products" items={found.rows.map((p) => ({ id: p.id, title: p.title, photo_url: p.photo_url, low: p.low_cents, high: p.high_cents, soldOut: p.sold_out, shopName: p.shop_name }))} />}
        </div>
        {(page > 1 || found.more) && (
          <p className="flex justify-between gap-4">
            {page > 1 ? <Link href={to(page - 1)} className={`${linkClass} inline-flex min-h-11 items-center`}>Back</Link> : <span />}
            {found.more && <Link href={to(page + 1)} className={`${linkClass} inline-flex min-h-11 items-center`}>More products</Link>}
          </p>
        )}
      </Section>
    </ShopFrame>
  );
}
