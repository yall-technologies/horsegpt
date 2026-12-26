import "server-only";
import type { ReactNode } from "react";
import { PageHeader, Card, EmptyState, EntityShell, ButtonLink } from "@core/ui";
import { readLiveFlag } from "@core/policy/live-flag";
import { Failed } from "@/components/market/bits";
import { getMe, supabaseServer } from "@core/supabase/server";
import { myShop, shopProducts } from "../data/shop-read";
import { CounterTopBooth } from "./countertop-booth";

const BARE_20 = 20;

export async function CounterTopPage() {
  if (!(await readLiveFlag("market_booth"))) {
    return <Booth><EmptyState icon="farm" title="Booth sales aren't switched on right now" action={{ label: "Go to the marketplace", href: "/market" }} /></Booth>;
  }
  const { shop, failed, userId } = await myShop();
  if (!userId) return <Booth><EmptyState icon="farm" title="Sign in to use the booth" action={{ label: "Sign in", href: "/signin" }} /></Booth>;
  if (failed) return <Booth><Failed what="your shop" href="/pos" /></Booth>;
  if (!shop) return <Booth><EmptyState icon="farm" title="Open a shop first" body="The booth sells what's in your shop." action={{ label: "Open a shop", href: "/shop/manage" }} /></Booth>;
  const products = await shopProducts(shop.id);
  const items = products.rows.flatMap((p) => p.shop_variants.map((v) => ({ variant: v.id, title: v.label ? `${p.title} (${v.label})` : p.title, price_cents: v.price_cents, stock: v.stock })));
  return (
    <Booth sub={shop.name}>
      {products.failed ? <Failed what="your products" href="/pos" />
        : !items.length ? <EmptyState icon="farm" title="Nothing to sell yet" body="Put a product on sale in your shop and it shows here." action={{ label: "Go to my shop", href: "/shop/manage" }} />
        : <CounterTopBooth shop={shop.id} items={items} />}
    </Booth>
  );
}

const Booth = ({ sub = "Sell at your booth, with or without signal.", children }: { sub?: string; children: ReactNode }) => (
  <div className="mx-auto grid w-full min-w-0 max-w-[900px] content-start gap-4">
    <PageHeader title="Booth sales" sub={sub} action={<ButtonLink href="/shop/manage">My shop</ButtonLink>} />
    {children}
  </div>
);

export async function CrewPayPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const runs = ((await sb.from("crewpay_runs").select("id, amount_cents, status").limit(BARE_20)).data ?? []) as
    { id: string; amount_cents: number; status: string }[];
  return (
    <div className="grid gap-4">
      <PageHeader title="CrewPay" sub="Pay barn crew from held payouts after Gate 2." />
      <EntityShell entityType="person" entityUuid={me?.userId ?? ""} title="Crew" role="Owner" claimed={Boolean(me)}>
        <Card>
          <p>Crew runs stay held until payout screens and dual-key signing pass.</p>
          <ul className="mt-2 grid gap-1">{runs.map((r) => <li key={r.id}>{r.status}: {r.amount_cents}</li>)}</ul>
          <ButtonLink href="/wallet">Wallet</ButtonLink>
        </Card>
      </EntityShell>
    </div>
  );
}

export async function StableCoverPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const rows = ((await sb.from("stablecover_policies").select("id, status").limit(BARE_20)).data ?? []) as { id: string; status: string }[];
  return (
    <div className="grid gap-4">
      <PageHeader title="StableCover" sub="Horse insurance with 1-tap verified record share." />
      <EntityShell entityType="health_compliance_cert" entityUuid={me?.userId ?? ""} title="Cover" role="Horse" claimed={Boolean(me)}>
        <Card>
          <p>Share verified VetVault records with a carrier in one tap.</p>
          <ul className="mt-2 grid gap-1">{rows.map((r) => <li key={r.id}>{r.status}</li>)}</ul>
          <ButtonLink href="/health">VetVault</ButtonLink>
        </Card>
      </EntityShell>
    </div>
  );
}

export async function FarmFundPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const rows = ((await sb.from("farmfund_shares").select("id, status").limit(BARE_20)).data ?? []) as { id: string; status: string }[];
  return (
    <div className="grid gap-4">
      <PageHeader title="FarmFund" sub="Lender 1-tap verified share of horse and barn records." />
      <EntityShell entityType="document_artifact" entityUuid={me?.userId ?? ""} title="Fund" role="Owner" claimed={Boolean(me)}>
        <Card>
          <p>Send a verified packet to a lender without copying raw tax IDs.</p>
          <ul className="mt-2 grid gap-1">{rows.map((r) => <li key={r.id}>{r.status}</li>)}</ul>
        </Card>
      </EntityShell>
    </div>
  );
}
