import "server-only";
import { PageHeader, Card, Badge, EntityShell, ButtonLink } from "@core/ui";
import { getMe } from "@core/supabase/server";

export async function TradingPostPage() {
  const me = await getMe();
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
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink href="/market">Browse</ButtonLink>
            <ButtonLink href="/pos">CounterTop</ButtonLink>
            <ButtonLink href="/papers">DealPapers</ButtonLink>
          </div>
          <p className="sr-only">Yalls Pay is on every checkout.</p>
        </Card>
      </EntityShell>
    </div>
  );
}
