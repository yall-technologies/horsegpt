import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { PayBy, PayRun, Person, Work, WorkerType } from "../domain/crew";

type PersonRow = { id: string; name: string; worker_type: WorkerType; pay_by: PayBy; rate_cents: number; phone: string | null; notes: string | null; form_on_file: boolean; user_id: string | null; archived_at: string | null };
type WorkRow = { id: string; crew_id: string; worked_on: string; qty: number; rate_cents: number; amount_cents: number; what: string | null; run_id: string | null };
type RunRow = { id: string; crew_id: string; amount_cents: number; paid_on: string; paid_how: string | null };

const person = (p: PersonRow): Person => ({ id: p.id, name: p.name, type: p.worker_type, payBy: p.pay_by, rateCents: p.rate_cents, phone: p.phone, notes: p.notes, formOnFile: p.form_on_file, userId: p.user_id, away: p.archived_at !== null });

/** Everyone the open book pays, what each is owed now, and what each was paid since the first day of last year. */
export async function crewOfBook(book: Book, since: string) {
  const { sb } = await db();
  const all = sb.from("money_crew").select("id,name,worker_type,pay_by,rate_cents,phone,notes,form_on_file,user_id,archived_at");
  const r = await loadRows<PersonRow>((book.barnId ? all.eq("barn_id", book.barnId) : all.is("barn_id", null).eq("created_by", book.ownerId)).order("name"));
  const ids = r.rows.map((p) => p.id);
  const [work, runs] = ids.length
    ? await Promise.all([
      loadRows<WorkRow>(sb.from("money_work").select("id,crew_id,worked_on,qty,rate_cents,amount_cents,what,run_id").in("crew_id", ids).is("run_id", null).order("worked_on", { ascending: false })),
      loadRows<RunRow>(sb.from("crewpay_runs").select("id,crew_id,amount_cents,paid_on,paid_how").in("crew_id", ids).gte("paid_on", since).order("paid_on", { ascending: false })),
    ])
    : [{ rows: [] as WorkRow[], state: "ok" as const }, { rows: [] as RunRow[], state: "ok" as const }];
  const state = [r, work, runs].find((x) => x.state !== "ok")?.state ?? "ok";
  return {
    state,
    people: r.rows.map(person),
    unpaid: work.rows.map((w): Work & { crewId: string } => ({ id: w.id, crewId: w.crew_id, day: w.worked_on, qty: Number(w.qty), rateCents: w.rate_cents, cents: w.amount_cents, what: w.what, paid: false })),
    runs: runs.rows.map((x): PayRun => ({ id: x.id, crewId: x.crew_id, cents: x.amount_cents, paidOn: x.paid_on, how: x.paid_how })),
  };
}

/** One person's work, paid and unpaid, newest first. */
export async function workOfPerson(crewId: string, limit: number) {
  const { sb } = await db();
  const r = await loadRows<WorkRow>(sb.from("money_work").select("id,crew_id,worked_on,qty,rate_cents,amount_cents,what,run_id").eq("crew_id", crewId).order("worked_on", { ascending: false }).limit(limit));
  return { state: r.state, work: r.rows.map((w): Work => ({ id: w.id, day: w.worked_on, qty: Number(w.qty), rateCents: w.rate_cents, cents: w.amount_cents, what: w.what, paid: w.run_id !== null })) };
}
