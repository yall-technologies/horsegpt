import "server-only";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";

export type DnaOrder = { id: string; lab: string; status: string; price_cents: number; sire_ok: boolean | null; dam_ok: boolean | null; papers_path: string | null; created_at: string;
  events: { status: string; note: string | null; at: string }[] };
const LINK_SECONDS = 3600;

// S18: the horse's latest DNA order with its dated steps, the kit price, and a link to the papers when issued.
export async function dnaFor(animalId: string) {
  const sb = await supabaseServer();
  const [{ dna_kit_price_cents: price }, horse, orders] = await Promise.all([
    liveNumbers(["dna_kit_price_cents"] as const),
    sb.from("animals").select("id,name,barn_name,sire,dam,registry_ref").eq("id", animalId).maybeSingle(),
    sb.from("dna_orders").select("id,lab,status,price_cents,sire_ok,dam_ok,papers_path,created_at,dna_order_events(status,note,at)").eq("animal_id", animalId).order("created_at", { ascending: false }).limit(1),
  ]);
  const order = ((orders.data ?? [])[0] ?? null) as (Omit<DnaOrder, "events"> & { dna_order_events: DnaOrder["events"] }) | null;
  const papers = order?.papers_path ? (await supabaseService()?.storage.from("records").createSignedUrl(order.papers_path, LINK_SECONDS))?.data?.signedUrl ?? null : null;
  return { price, horse: horse.data as { id: string; name: string; barn_name: string | null; sire: string | null; dam: string | null; registry_ref: string | null } | null,
    order: order ? { ...order, events: [...order.dna_order_events].sort((a, b) => a.at.localeCompare(b.at)) } : null, papers, error: Boolean(orders.error) };
}
