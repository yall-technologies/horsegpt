import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "@features/money";
import { isPart, type Application, type PartKey, type Status } from "../domain/application";

type Row = {
  id: string; created_by: string; barn_id: string | null; program_id: string | null; name: string; status: Status; due_on: string | null; sent_on: string | null; asked_cents: number | null; given_cents: number | null;
  applicant: string | null; statement: string | null; notes: string | null; parts: string[];
};
type ItemRow = { id: string; application_id: string; label: string; part: PartKey | null; done: boolean };

/** The open book's applications, or the one asked for, each with its papers. */
export async function applicationsOf(book: Book, only?: string): Promise<Loaded<Application>> {
  const { sb } = await db();
  let all = sb.from("fund_applications").select("id,created_by,barn_id,program_id,name,status,due_on,sent_on,asked_cents,given_cents,applicant,statement,notes,parts");
  if (only) all = all.eq("id", only);
  const r = await loadRows<Row>(book.barnId ? all.eq("barn_id", book.barnId) : all.is("barn_id", null).eq("created_by", book.ownerId));
  if (r.state !== "ok" || !r.rows.length) return { state: r.state, rows: [] };
  const items = await loadRows<ItemRow>(sb.from("fund_application_items").select("id,application_id,label,part,done").in("application_id", r.rows.map((a) => a.id)).order("position"));
  return {
    state: items.state,
    rows: r.rows.map((a) => ({
      id: a.id, barnId: a.barn_id, ownerId: a.created_by, programId: a.program_id, name: a.name, status: a.status, dueOn: a.due_on, sentOn: a.sent_on, askedCents: a.asked_cents, givenCents: a.given_cents,
      applicant: a.applicant, statement: a.statement, notes: a.notes, parts: a.parts.filter(isPart), papers: items.rows.filter((i) => i.application_id === a.id).map(({ id, label, part, done }) => ({ id, label, part, done })),
    })),
  };
}
