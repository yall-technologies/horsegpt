import "server-only";
import { PageHeader, Card, EntityShell, ButtonLink } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { CounterTopBooth } from "./countertop-booth";

const BARE_20 = 20;

export async function CounterTopPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const tickets = ((await sb.from("countertop_tickets").select("id, quote_cents, status").limit(BARE_20)).data ?? []) as
    { id: string; quote_cents: number; status: string }[];
  return (
    <div className="grid gap-4">
      <PageHeader title="CounterTop" sub="Offline-first booth POS with quote-to-pay." />
      <EntityShell entityType="listing_offer_order" entityUuid={me?.userId ?? ""} title="Booth" role="Owner" claimed={Boolean(me)}>
        <CounterTopBooth />
        <Card>
          <p className="mb-2">Saved booth tickets</p>
          <ul className="grid gap-1">{tickets.map((t) => <li key={t.id}>{t.status}: {t.quote_cents}</li>)}</ul>
        </Card>
      </EntityShell>
    </div>
  );
}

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

export async function DealPapersPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const rows = ((await sb.from("dealpapers").select("id, kind, status").limit(BARE_20)).data ?? []) as
    { id: string; kind: string; status: string }[];
  return (
    <div className="grid gap-4">
      <PageHeader title="DealPapers" sub="Contracts, waivers, and bills of sale with renewal alerts and in-app signing." />
      <EntityShell entityType="contract_legal_waiver" entityUuid={me?.userId ?? ""} title="Papers" role="Owner" claimed={Boolean(me)}>
        <Card>
          <p>A settled TradingPost sale writes a signed bill of sale here.</p>
          <ul className="mt-2 grid gap-1">{rows.map((r) => <li key={r.id}>{r.kind}: {r.status}</li>)}</ul>
          <ButtonLink href="/market">TradingPost</ButtonLink>
        </Card>
      </EntityShell>
    </div>
  );
}
