import "server-only";
import { PageHeader, Card, EntityShell, ButtonLink } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";

const BARE_20 = 20;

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
