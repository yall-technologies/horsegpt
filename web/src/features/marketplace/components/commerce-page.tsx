import "server-only";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";
import { CounterTopBooth } from "./countertop-booth";
import { SimpleList } from "./simple-list";

const LIST_MAX = 20;
const CENTS_PER_DOLLAR = 100;
const usd = (cents: number) => (cents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });

async function rowsOf<T>(table: string, columns: string): Promise<T[]> {
  const sb = await supabaseServer();
  return ((await sb.from(table).select(columns).limit(LIST_MAX)).data ?? []) as T[];
}

export async function CounterTopPage() {
  const tickets = await rowsOf<{ id: string; quote_cents: number; status: string }>("countertop_tickets", "id, quote_cents, status");
  return (
    <div className="mx-auto grid w-full max-w-[560px] gap-5">
      <PageHeader title="CounterTop" sub="Take a payment at your booth" />
      <CounterTopBooth />
      <SimpleList title="Saved sales" rows={tickets.map((t) => ({ id: t.id, main: usd(t.quote_cents), side: t.status }))} />
    </div>
  );
}

export async function CrewPayPage() {
  const runs = await rowsOf<{ id: string; amount_cents: number; status: string }>("crewpay_runs", "id, amount_cents, status");
  return (
    <div className="mx-auto grid w-full max-w-[560px] gap-5">
      <PageHeader title="CrewPay" sub="Pay your barn help" />
      {runs.length === 0 ? <EmptyState icon="wallet" title="No payments to your crew yet" body="Payments show here, with the ones still waiting on approval." action={{ label: "Open Yalls Cash", href: "/wallet" }} /> : null}
      <SimpleList title="Payments" rows={runs.map((r) => ({ id: r.id, main: usd(r.amount_cents), side: r.status }))} />
    </div>
  );
}

export async function StableCoverPage() {
  const rows = await rowsOf<{ id: string; status: string }>("stablecover_policies", "id, status");
  return (
    <div className="mx-auto grid w-full max-w-[560px] gap-5">
      <PageHeader title="StableCover" sub="Horse insurance" />
      {rows.length === 0 ? <EmptyState icon="horse" title="No policies yet" body="Your horse's health records are what an insurer asks for first." action={{ label: "Open VetVault", href: "/health" }} /> : null}
      <SimpleList title="Policies" rows={rows.map((r) => ({ id: r.id, main: "Policy", side: r.status }))} />
    </div>
  );
}

export async function FarmFundPage() {
  const rows = await rowsOf<{ id: string; status: string }>("farmfund_shares", "id, status");
  return (
    <div className="mx-auto grid w-full max-w-[560px] gap-5">
      <PageHeader title="FarmFund" sub="Share your records with a lender" />
      {rows.length === 0 ? <EmptyState icon="doc" title="Nothing shared yet" body="Records you share with a lender show here." /> : null}
      <SimpleList title="Shared with lenders" rows={rows.map((r) => ({ id: r.id, main: "Records", side: r.status }))} />
    </div>
  );
}

export async function DealPapersPage() {
  const rows = await rowsOf<{ id: string; kind: string; status: string }>("dealpapers", "id, kind, status");
  return (
    <div className="mx-auto grid w-full max-w-[560px] gap-5">
      <PageHeader title="DealPapers" sub="Contracts, waivers and bills of sale" action={<ButtonLink href="/market" size="sm">Open market</ButtonLink>} />
      {rows.length === 0 ? <EmptyState icon="doc" title="No papers yet" body="The papers from your sales are kept here." /> : null}
      <SimpleList title="Papers" rows={rows.map((r) => ({ id: r.id, main: r.kind.replaceAll("_", " "), side: r.status }))} />
    </div>
  );
}
