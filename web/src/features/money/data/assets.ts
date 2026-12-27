import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Asset, AssetKind } from "../domain/assets";
import type { Book } from "../domain/book";

type Row = { id: string; side: "own" | "owe"; kind: AssetKind; name: string; animal_id: string | null; value_cents: number | string; cost_cents: number | string | null; bought_on: string | null; payment_cents: number | string | null; rate_pct: number | string | null; notes: string | null };
const num = (v: number | string | null) => (v === null ? null : Number(v));

/** What one set of books owns and owes, biggest first. Only for people who can change the books. */
export async function bookAssets(book: Book): Promise<Loaded<Asset>> {
  const { sb } = await db();
  const q = sb.from("money_assets").select("id,side,kind,name,animal_id,value_cents,cost_cents,bought_on,payment_cents,rate_pct,notes");
  const r = await loadRows<Row>((book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("created_by", book.ownerId)).order("value_cents", { ascending: false }));
  return { state: r.state, rows: r.rows.map((a) => ({ id: a.id, side: a.side, kind: a.kind, name: a.name, animalId: a.animal_id, cents: Number(a.value_cents), costCents: num(a.cost_cents), boughtOn: a.bought_on, paymentCents: num(a.payment_cents), ratePct: num(a.rate_pct), notes: a.notes })) };
}
