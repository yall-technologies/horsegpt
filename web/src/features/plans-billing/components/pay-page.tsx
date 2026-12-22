import "server-only";
import { PageHeader, Card, Badge, EntityShell } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { PayIntentForm } from "./pay-intent-form";

export async function PayPage() {
  const me = await getMe();
  return (
    <div className="grid gap-4">
      <PageHeader title="Yalls Pay" sub="One-tap checkout for plans, entries, marketplace, and barn bills. Every charge carries an Idempotency-Key." />
      <EntityShell entityType="financial_ledger_entry" entityUuid={me?.userId ?? ""} title={me?.handle ?? "Member"} role="Owner" claimed={Boolean(me)}>
        <Card>
          <p className="mb-3">Sellers can list and sell immediately. Payouts stay held until Gate 2.</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone="teal">Platform + Connect</Badge>
            <Badge>Double-entry ledger</Badge>
          </div>
          <div className="mt-4"><PayIntentForm /></div>
        </Card>
      </EntityShell>
    </div>
  );
}
