import "server-only";
import { PageHeader, Card, EntityShell, ButtonLink } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { CounterTopBooth } from "./countertop-booth";

export async function CounterTopPage() {
  const me = await getMe();
  return (
    <div className="grid gap-4">
      <PageHeader title="CounterTop" sub="Offline-first booth POS with quote-to-pay." />
      <EntityShell entityType="listing_offer_order" entityUuid={me?.userId ?? ""} title="Booth" role="Owner" claimed={Boolean(me)}>
        <CounterTopBooth />
      </EntityShell>
    </div>
  );
}

export async function CrewPayPage() {
  const me = await getMe();
  return (
    <div className="grid gap-4">
      <PageHeader title="CrewPay" sub="Pay barn crew from held payouts after Gate 2." />
      <EntityShell entityType="person" entityUuid={me?.userId ?? ""} title="Crew" role="Owner" claimed={Boolean(me)}>
        <Card><p>Crew runs stay held until payout screens and dual-key signing pass.</p><ButtonLink href="/wallet">Wallet</ButtonLink></Card>
      </EntityShell>
    </div>
  );
}

export async function StableCoverPage() {
  const me = await getMe();
  return (
    <div className="grid gap-4">
      <PageHeader title="StableCover" sub="Horse insurance with 1-tap verified record share." />
      <EntityShell entityType="health_compliance_cert" entityUuid={me?.userId ?? ""} title="Cover" role="Horse" claimed={Boolean(me)}>
        <Card><p>Share verified VetVault records with a carrier in one tap.</p><ButtonLink href="/health">VetVault</ButtonLink></Card>
      </EntityShell>
    </div>
  );
}

export async function FarmFundPage() {
  const me = await getMe();
  return (
    <div className="grid gap-4">
      <PageHeader title="FarmFund" sub="Lender 1-tap verified share of horse and barn records." />
      <EntityShell entityType="document_artifact" entityUuid={me?.userId ?? ""} title="Fund" role="Owner" claimed={Boolean(me)}>
        <Card><p>Send a verified packet to a lender without copying raw tax IDs.</p></Card>
      </EntityShell>
    </div>
  );
}

export async function DealPapersPage() {
  const me = await getMe();
  return (
    <div className="grid gap-4">
      <PageHeader title="DealPapers" sub="Contracts, waivers, and bills of sale with renewal alerts and in-app signing." />
      <EntityShell entityType="contract_legal_waiver" entityUuid={me?.userId ?? ""} title="Papers" role="Owner" claimed={Boolean(me)}>
        <Card><p>A settled TradingPost sale writes a signed bill of sale here.</p><ButtonLink href="/market">TradingPost</ButtonLink></Card>
      </EntityShell>
    </div>
  );
}
