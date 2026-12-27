import "server-only";
import { db } from "@core/data/db";
import type { Agreement, Offer } from "./rows";

export type MyOffer = Pick<Offer, "id" | "title" | "worker_type" | "pay_by" | "rate_cents" | "hours_week" | "starts_on" | "housing" | "terms" | "status"> & { place: string | null };
export type MyPay = {
  id: string; from: string; through: string; status: string; paid_on: string | null; paid_how: string | null; hours: number; overtime: number; double: number;
  work_cents: number; extra_cents: number; add_cents: number; add_why: string | null; off_cents: number; off_why: string | null; total_cents: number;
};
export type FixedHours = { id: string; was_in: string; was_out: string | null; now_in: string; now_out: string };
export type MyJob = {
  id: string; place: string | null; barn_id: string | null; name: string; pay_by: string; rate_cents: number; over: boolean; young: boolean; held: boolean; fixed: FixedHours[]; waiting_hours: number; work: { id: string; day: string; qty: number; cents: number }[]; pay: MyPay[];
  agreements: Omit<Agreement, "crew_id" | "agreed_here">[]; lessons: number; has_lessons: boolean; housing: { name: string | null; from: string; to: string | null; charge_cents: number } | null;
};
/** What the member may see about their own work. The database leaves out notes, references and anybody else's pay. */
export async function loadMine(): Promise<{ offers: MyOffer[]; jobs: MyJob[]; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { offers: [], jobs: [], failed: true };
  const { data, error } = await sb.rpc("crew_mine");
  const d = data as { offers: MyOffer[]; jobs: MyJob[] } | null;
  return { offers: d?.offers ?? [], jobs: d?.jobs ?? [], failed: Boolean(error) || !d };
}
