import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

type Row = {
  id: string; kind: string; kind_key: string | null; company: string | null; claim_phone: string | null; covers_cents: number | null; deductible_cents: number | null; starts_on: string | null; ends_on: string | null;
  notice_hours: number | null; owner_id: string; barn_id: string | null; horse_uuid: string | null; horse: { name: string; barn_name: string | null } | null;
  covers: { cover_key: string; limit_cents: number | null }[]; claims: { happened_on: string; what: string; status: string }[]; clocks: { what: string; due_at: string; told_at: string | null; closed_at: string | null }[];
};
export type MyPolicy = Omit<Row, "horse"> & { horse: string | null };
const COLUMNS = "id,kind,kind_key,company,claim_phone,covers_cents,deductible_cents,starts_on,ends_on,notice_hours,owner_id,barn_id,horse_uuid,horse:animals(name,barn_name),covers:stablecover_covers(cover_key,limit_cents),claims:money_claims(happened_on,what,status),clocks:stablecover_clocks(what,due_at,told_at,closed_at)";
type BookRow = { owner_id: string; barn_id: string | null; can_change: boolean };

/** Every policy in the books this member keeps. Null when they couldn't be read. Filtered by book, so an admin gets only their own here. */
export async function myPolicies(): Promise<MyPolicy[] | null> {
  const { sb } = await db();
  const [books, r] = await Promise.all([loadRows<BookRow>(sb.rpc("money_my_books")), loadRows<Row>(sb.from("stablecover_policies").select(COLUMNS).order("ends_on"))]);
  if (books.state !== "ok" || r.state !== "ok") return null;
  const mine = (p: Row) => books.rows.some((b) => b.can_change && (b.barn_id ? b.barn_id === p.barn_id : !p.barn_id && b.owner_id === p.owner_id));
  return r.rows.filter(mine).map((p) => ({ ...p, horse: p.horse ? p.horse.barn_name?.trim() || p.horse.name : null }));
}
