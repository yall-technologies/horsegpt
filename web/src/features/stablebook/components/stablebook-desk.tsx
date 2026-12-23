import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { keepRegisteredName, lockRegistryRef, displayName } from "../domain/names";
import { recordOwnerOfRecord, setCurrentOwner } from "../domain/owners";
import { sharesBalance, ledgerCascade } from "../domain/shares";
import { dnaQuote, vglPapersReady } from "../domain/dna";
import { closeTemporal } from "../domain/temporal";
import { OwnerHistoryForm } from "./owner-history-form";
import { LIST } from "../config/limits";

const CENTS_PER_DOLLAR = 100;
const usd = (cents: number) => (cents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });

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
    return <ErrorState title="Could not load StableBook" body="Check your signal and try again." />;
  }
  const horse = ((horses.data ?? []) as { id: string; name: string; barn_name: string | null; registry_ref: string | null; registry_locked: boolean | null; current_owner: string | null }[])[0];
  if (!horse) {
    return <Card>Add a horse to see its names, owners, shares and DNA papers.</Card>;
  }
  const [history, shares, prices, papers, orders, graphEdges] = await Promise.all([
    sb.from("stablebook_owner_history").select("owner_name, started_on, ended_on, status").eq("owner_id", me.userId).eq("animal_id", horse.id).order("started_on", { ascending: false }).limit(LIST.rows),
    sb.from("stablebook_share_rows").select("holder_label, share_bps, permission, ledger_cascade").eq("owner_id", me.userId).eq("animal_id", horse.id).limit(LIST.rows),
    sb.from("stablebook_dna_prices").select("lab_key, lab_label, price_cents, delivers_pdf").limit(LIST.rows),
    sb.from("paper_field_maps").select("field_key, page, box, quote").eq("animal_id", horse.id).limit(LIST.rows),
    sb.from("stablebook_dna_orders").select("lab_key, papers_pdf_path").eq("owner_id", me.userId).eq("animal_id", horse.id).limit(LIST.rows),
    sb.from("graph_edges").select("from_uuid, relation_type, valid_to, is_active").eq("from_uuid", horse.id).eq("relation_type", "owned_by").limit(LIST.rows),
  ]);
  const readError = history.error || shares.error || prices.error || papers.error || orders.error || graphEdges.error;
  if (readError) {
    return <ErrorState title="Could not load StableBook records" body="Check your signal and try again." />;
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
  const split = sharesBalance(shareRows.map((r) => ({ holderKind: "co_owner", holderLabel: r.holder_label, shareBps: r.share_bps, permission: r.permission })));
  const paperNames = ((papers.data ?? []) as { field_key: string; quote: string | null }[]).map((p) => p.quote || p.field_key.replaceAll("_", " "));
  const facts: [string, string][] = [
    ["Name", displayName(names)],
    ["Registry number", locked || "Not added"],
    ["Owner now", kept.currentOwner || "Not added"],
    ["Owners on record", String(ownedEdges.filter((e) => e.active).length + closed.filter((e) => !e.active).length)],
    ["Shares", shareRows.length === 0 ? "One owner" : split ? "Add up to 100%" : "Don't add up to 100% yet"],
    ["Shares the bills", shareRows.some((r) => ledgerCascade(r.permission)) ? "Yes" : "No"],
    ["DNA test", price ? `${price.labLabel}, ${usd(price.priceCents)}` : "UC Davis VGL"],
    ["DNA papers", papersReady ? "Ready" : "Not yet"],
    ["Read from papers", paperNames.join(", ") || "Nothing yet"],
  ];
  return (
    <div className="grid gap-5">
      <dl className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-card">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-muted">{label}</dt><dd className="text-right font-semibold long-text">{value}</dd>
          </div>
        ))}
      </dl>
      {historyRows.length > 0 ? (
        <Card>
          <h2 className="text-[18px]">Past owners</h2>
          <ul className="mt-2 grid gap-2">{historyRows.map((row) => (
            <li key={`${row.owner_name}-${row.started_on}`}>{row.owner_name}, from {row.started_on}</li>
          ))}</ul>
        </Card>
      ) : null}
      <OwnerHistoryForm animalId={horse.id} />
    </div>
  );
}
