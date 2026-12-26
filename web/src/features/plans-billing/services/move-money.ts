import "server-only";
import { supabaseService } from "@core/supabase/service";
import { settlePayment, type Settled } from "../domain/settle-payment";
import type { CashPartner } from "./cash-partner";

type Facts = { status: string; cents: number; from_account: string | null; to_account: string | null };

/** Pays a transfer cash_send let through, by asking the partner, and records what it said. */
export async function moveMoney(partner: CashPartner, id: string): Promise<Settled> {
  const svc = supabaseService();
  if (!svc) return "pending";
  const { data } = await svc.rpc("cash_send_facts", { p_transfer: id });
  const t = (data as Facts[] | null)?.[0];
  if (!t) return "pending";
  if (t.status !== "pending") return t.status === "released" ? "released" : "failed";
  const { from_account: from, to_account: to } = t;
  if (!from || !to) return "pending";
  return settlePayment(
    () => partner.pay({ id, from, to, cents: t.cents }),
    async (a) => {
      const { error } = await svc.rpc("cash_send_finish", { p_transfer: id, p_paid: a.paid, p_ref: a.paid ? a.ref : null, p_why: a.paid ? null : a.why });
      return !error;
    },
  );
}
