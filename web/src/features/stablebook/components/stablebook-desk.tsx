import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { keepRegisteredName, lockRegistryRef, displayName } from "../domain/names";
import { recordOwnerOfRecord, setCurrentOwner } from "../domain/owners";
import { sharesBalance, ledgerCascade } from "../domain/shares";
import { dnaQuote, vglPapersReady } from "../domain/dna";
import { closeTemporal } from "../domain/temporal";
import { recordOwnerAction } from "../actions/record-owner";
import { LIST } from "../config/limits";

export async function StableBookDesk() {
  const me = await getMe();
  if (!me) return null;
  const sb = await supabaseServer();
  const horses = await sb.from("animals")
    .select("id, name, barn_name, registry_ref, registry_locked, current_owner")
    .eq("owner_id", me.userId)
    .order("created_at", { ascending: false })
    .limit(LIST.rows);
  if (horses.error) {
    return <ErrorState title="Could not load StableBook" body={horses.error.message} />;
  }
  const horse = ((horses.data ?? []) as { id: string; name: string; barn_name: string | null; registry_ref: string | null; registry_locked: boolean | null; current_owner: string | null }[])[0];
  if (!horse) {
    return <Card>Add a horse to see registered name, owner history, shares, and DNA papers.</Card>;
  }
  const [history, shares, prices, papers, orders, graphEdges] = await Promise.all([
    sb.from("stablebook_owner_history").select("owner_name, started_on, ended_on, status").eq("owner_id", me.userId).order("started_on", { ascending: false }).limit(LIST.rows),
    sb.from("stablebook_share_rows").select("holder_label, share_bps, permission, ledger_cascade").eq("owner_id", me.userId).limit(LIST.rows),
    sb.from("stablebook_dna_prices").select("lab_key, lab_label, price_cents, delivers_pdf").limit(LIST.rows),
    sb.from("paper_field_maps").select("field_key, page, box, quote").eq("animal_id", horse.id).limit(LIST.rows),
    sb.from("stablebook_dna_orders").select("lab_key, papers_pdf_path").eq("owner_id", me.userId).limit(LIST.rows),
    sb.from("graph_edges").select("from_uuid, relation_type, valid_to, is_active").eq("from_uuid", horse.id).eq("relation_type", "owned_by").limit(LIST.rows),
  ]);
  const readError = history.error || shares.error || prices.error || papers.error || orders.error || graphEdges.error;
  if (readError) {
    return <ErrorState title="Could not load StableBook records" body={readError.message} />;
  }
  const names = keepRegisteredName({ registered: horse.name, barn: horse.barn_name }, horse.barn_name);
  const locked = lockRegistryRef(horse.registry_ref, Boolean(horse.registry_locked), horse.registry_ref);
  const historyRows = ((history.data ?? []) as { owner_name: string; started_on: string; ended_on: string | null; status: string }[]);
  const owners = recordOwnerOfRecord({
    currentOwner: horse.current_owner,
    history: historyRows.map((row) => ({ name: row.owner_name, startedOn: row.started_on, endedOn: row.ended_on })),
  }, historyRows[0]?.owner_name ?? horse.current_owner ?? "", historyRows[0]?.started_on ?? "");
  const kept = setCurrentOwner(owners, horse.current_owner ?? owners.currentOwner ?? "");
  const shareRows = ((shares.data ?? []) as { holder_label: string; share_bps: number; permission: "view" | "add_records" | "edit"; ledger_cascade: boolean }[]);
  const priceRows = ((prices.data ?? []) as { lab_key: string; lab_label: string; price_cents: number; delivers_pdf: boolean }[])
    .map((row) => ({ labKey: row.lab_key, labLabel: row.lab_label, priceCents: row.price_cents, deliversPdf: row.delivers_pdf }));
  const price = dnaQuote(priceRows, "uc_davis_vgl");
  const order = ((orders.data ?? []) as { lab_key: string; papers_pdf_path: string | null }[])[0];
  const papersReady = vglPapersReady({ labKey: order?.lab_key ?? "uc_davis_vgl", papersPdfPath: order?.papers_pdf_path ?? null });
  const ownedEdges = ((graphEdges.data ?? []) as { from_uuid: string; relation_type: string; valid_to: string | null; is_active: boolean }[])
    .map((edge) => ({ relation: edge.relation_type, validTo: edge.valid_to, active: Boolean(edge.is_active) }));
  const closed = closeTemporal(ownedEdges, "owned_by", new Date().toISOString());
  return (
    <div className="grid gap-3">
      <Card>{displayName(names)}. Registry lock holds {locked || "no registry number"}. Current owner stays {kept.currentOwner || "unset"}.</Card>
      <Card>
        Owner history
        <ul>{historyRows.map((row) => (
          <li key={`${row.owner_name}-${row.started_on}`}>{row.owner_name} from {row.started_on}</li>
        ))}</ul>
        <form action={recordOwnerAction} className="mt-2 grid gap-2">
          <input type="hidden" name="animal" value={horse.id} />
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
      <Card>Ownership graph edges: {ownedEdges.length === 0 ? "none on file" : `${ownedEdges.filter((e) => e.active).length} active (${closed.filter((e) => !e.active).length} after temporal close)`}.</Card>
    </div>
  );
}
