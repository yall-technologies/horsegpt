import { Card } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";
import { keepRegisteredName, lockRegistryRef, displayName } from "../domain/names";
import { recordOwnerOfRecord, setCurrentOwner } from "../domain/owners";
import { sharesBalance, ledgerCascade } from "../domain/shares";
import { dnaQuote, vglPapersReady } from "../domain/dna";
import { closeTemporal } from "../domain/temporal";
import { recordOwnerAction } from "../actions/record-owner";
import { LIST } from "../config/limits";

export async function StableBookDesk() {
  const sb = await supabaseServer();
  const [history, shares, prices, papers, orders] = await Promise.all([
    sb.from("stablebook_owner_history").select("owner_name, started_on, ended_on, status").limit(LIST.rows),
    sb.from("stablebook_share_rows").select("holder_label, share_bps, permission, ledger_cascade").limit(LIST.rows),
    sb.from("stablebook_dna_prices").select("lab_key, lab_label, price_cents, delivers_pdf").limit(LIST.rows),
    sb.from("paper_field_maps").select("field_key, page, box, quote").limit(LIST.rows),
    sb.from("stablebook_dna_orders").select("lab_key, papers_pdf_path").limit(LIST.rows),
  ]);
  const names = keepRegisteredName({ registered: "Registered", barn: "Barn" }, "Barn");
  const locked = lockRegistryRef("AQHA", true, "NEW");
  const owners = recordOwnerOfRecord({ currentOwner: "On record", history: [] }, "Next owner", "2026-01-01");
  const kept = setCurrentOwner(owners, owners.currentOwner ?? "On record");
  const shareRows = ((shares.data ?? []) as { holder_label: string; share_bps: number; permission: "view" | "add_records" | "edit"; ledger_cascade: boolean }[]);
  const priceRows = ((prices.data ?? []) as { lab_key: string; lab_label: string; price_cents: number; delivers_pdf: boolean }[])
    .map((row) => ({ labKey: row.lab_key, labLabel: row.lab_label, priceCents: row.price_cents, deliversPdf: row.delivers_pdf }));
  const price = dnaQuote(priceRows, "uc_davis_vgl");
  const order = ((orders.data ?? []) as { lab_key: string; papers_pdf_path: string | null }[])[0];
  const papersReady = vglPapersReady({ labKey: order?.lab_key ?? "uc_davis_vgl", papersPdfPath: order?.papers_pdf_path ?? null });
  const closed = closeTemporal([{ relation: "owned_by", validTo: null, active: true }], "owned_by", "now");
  return (
    <div className="grid gap-3">
      <Card>{displayName(names)}. Registry lock holds {locked}. Current owner stays {kept.currentOwner}.</Card>
      <Card>
        Owner history
        <ul>{((history.data ?? []) as { owner_name: string; started_on: string }[]).map((row) => (
          <li key={`${row.owner_name}-${row.started_on}`}>{row.owner_name} from {row.started_on}</li>
        ))}</ul>
        <form action={recordOwnerAction} className="mt-2 grid gap-2">
          <label className="grid gap-1">Horse id<input className="input min-h-12" name="animal" /></label>
          <label className="grid gap-1">Owner of record<input className="input min-h-12" name="owner" /></label>
          <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Record owner history</button>
        </form>
      </Card>
      <Card>
        Co-owner splits {sharesBalance(shareRows.map((r) => ({ holderKind: "co_owner", holderLabel: r.holder_label, shareBps: r.share_bps, permission: r.permission }))) ? "balance" : "need a full split"}.
        BarnLedger cascade: {shareRows.some((r) => ledgerCascade(r.permission)) ? "on" : "view only"}.
      </Card>
      <Card>DNA {price?.labLabel ?? "UC Davis VGL"} price {price?.priceCents ?? "from the price table"}. Papers ready: {papersReady ? "yes" : "no"}.</Card>
      <Card>Registration paper maps: {((papers.data ?? []) as { field_key: string; quote: string | null }[]).map((p) => p.quote || p.field_key).join(", ") || "none yet"}.</Card>
      <Card>Temporal close preview: {closed[0]?.active ? "open" : "closed"}.</Card>
    </div>
  );
}
