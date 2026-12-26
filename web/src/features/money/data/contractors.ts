import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { CENTS } from "../config/money-limits";
import type { Book } from "../domain/book";

export type Contractor = { id: string; name: string; cents: number; formOnFile: boolean };
type Row = { crew_id: string; amount_cents: number | string; money_crew: { name: string; worker_type: string; form_on_file: boolean } | null };

/** Contractors paid enough in a year that a 1099-NEC may be due (Admin sets the amount). */
export async function contractorsOver(book: Book, year: string): Promise<Loaded<Contractor>> {
  const { sb } = await db();
  const { money_1099_dollars: dollarsFrom } = await liveNumbers(["money_1099_dollars"]);
  const q = sb.from("crewpay_runs").select("crew_id,amount_cents,money_crew!inner(name,worker_type,form_on_file)")
    .eq("status", "paid").gte("paid_on", `${year}-01-01`).lte("paid_on", `${year}-12-31`);
  const r = await loadRows<Row>(book.barnId ? q.eq("barn_id", book.barnId) : q.is("barn_id", null).eq("owner_id", book.ownerId));
  const paid = new Map<string, Contractor>();
  for (const x of r.rows) {
    if (x.money_crew?.worker_type !== "contractor") continue;
    const c = paid.get(x.crew_id) ?? { id: x.crew_id, name: x.money_crew.name, cents: 0, formOnFile: x.money_crew.form_on_file };
    c.cents += Number(x.amount_cents);
    paid.set(x.crew_id, c);
  }
  return { state: r.state, rows: [...paid.values()].filter((c) => c.cents >= dollarsFrom * CENTS).sort((a, b) => b.cents - a.cents) };
}
