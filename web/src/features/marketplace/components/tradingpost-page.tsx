import "server-only";
import { PageHeader, Card, Badge, EntityShell, ButtonLink } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { SettleOrderForm } from "./settle-order-form";

const BARE_20 = 20;

export async function TradingPostPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const orders = ((await sb.from("tradingpost_orders").select("id, amount_cents, status").limit(BARE_20)).data ?? []) as
    { id: string; amount_cents: number; status: string }[];
  const leads = ((await sb.from("tradingpost_leads").select("id, kind, status").limit(BARE_20)).data ?? []) as
    { id: string; kind: string; status: string }[];
  return (
    <div className="grid gap-4">
      <PageHeader title="TradingPost" sub="Marketplace listings, horse sale leads, and pre-purchase exams. Sellers list immediately; payout waits for Gate 2." />
      <EntityShell entityType="listing_offer_order" entityUuid={me?.userId ?? ""} title="TradingPost" role="Owner" claimed={Boolean(me)}>
        <Card>
          <div className="flex flex-wrap gap-2">
            <Badge tone="teal">Horse sales leads</Badge>
            <Badge>Pre-purchase exam</Badge>
          </div>
          <p className="mt-3">A settled sale writes BarnLedger, InviteClub residuals, DealPapers, and a temporal owned_by transfer.</p>
          <ul className="mt-2 grid gap-1">{orders.map((o) => <li key={o.id}>{o.status}: {o.amount_cents}</li>)}</ul>
          <ul className="mt-2 grid gap-1">{leads.map((l) => <li key={l.id}>{l.kind}: {l.status}</li>)}</ul>
          <SettleOrderForm />
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink href="/market">Browse</ButtonLink>
            <ButtonLink href="/market/desk">Desk</ButtonLink>
            <ButtonLink href="/pos">CounterTop</ButtonLink>
            <ButtonLink href="/deal-papers">DealPapers</ButtonLink>
          </div>
        </Card>
      </EntityShell>
    </div>
  );
}
