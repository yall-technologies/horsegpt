import "server-only";
import { PageHeader, Card, Badge, EntityShell, ButtonLink } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function BarnLedgerPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const cats = ((await sb.from("barnledger_categories").select("category_key, label, kind").eq("active", true)).data ?? []) as
    { category_key: string; label: string; kind: string }[];
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-5">
      <PageHeader title="BarnLedger" sub="Your barn's books" />
      <EntityShell entityType="financial_ledger_entry" entityUuid={me?.userId ?? ""} title="Barn books" role="Owner" claimed={Boolean(me)}>
        <Card>
          <p className="mb-2">When a horse has more than one owner, each cost is split by who owned it that day.</p>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => <Badge key={c.category_key}>{c.label}</Badge>)}
          </div>
          <p className="mt-3 text-muted">This helps you sort costs. It is not tax advice.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink href="/money">Expenses</ButtonLink>
            <ButtonLink href="/money/year-end">Year-end</ButtonLink>
            <ButtonLink href="/wallet">Yalls Cash</ButtonLink>
          </div>
        </Card>
      </EntityShell>
    </div>
  );
}
