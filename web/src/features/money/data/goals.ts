import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "../domain/book";

export type Goal = { id: string; name: string; animalId: string | null; targetCents: number; savedCents: number; byOn: string | null; done: boolean };
type Row = { id: string; name: string; animal_id: string | null; target_cents: number | string; by_on: string | null; done_at: string | null; money_goal_adds: { amount_cents: number | string }[] | null };

/** What a set of books is saving for, the ones still going first. */
export async function listGoals(book: Book): Promise<Loaded<Goal>> {
  const { sb } = await db();
  const q = sb.from("money_goals").select("id,name,animal_id,target_cents,by_on,done_at,money_goal_adds(amount_cents)");
  const r = await loadRows<Row>((book.barnId ? q.eq("barn_id", book.barnId) : q.eq("created_by", book.ownerId).is("barn_id", null)).order("done_at", { nullsFirst: true }).order("created_at"));
  return { state: r.state, rows: r.rows.map((g) => ({ id: g.id, name: g.name, animalId: g.animal_id, targetCents: Number(g.target_cents), byOn: g.by_on, done: g.done_at !== null, savedCents: (g.money_goal_adds ?? []).reduce((n, a) => n + Number(a.amount_cents), 0) })) };
}
