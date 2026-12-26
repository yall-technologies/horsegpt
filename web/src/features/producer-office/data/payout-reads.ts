import "server-only";
import { cache } from "react";
import { db, loaded, type Loaded } from "@core/data/db";
import { readRows } from "./call";

export type PayoutRule = {
  id: string; key: string; name: string; note: string | null; source_url: string | null; active: boolean;
  max_office_pct: number | null; big_added_cents: number | null; big_max_office_pct: number | null; flyer_office_pct: number | null;
};
export type PlanRow = { division: string; sort: number; purse_cents: number | string; pcts: (number | string)[]; entries: number };
export type Payee = { payee_role: string; pct: number | string };
export type OpenPayout = { id: string; payee_role: string; amount_cents: number | string; results: { rider_name: string | null; horse_name: string | null } };

export const payoutRules = cache(async (): Promise<Loaded<PayoutRule>> => {
  const { sb } = await db();
  const { data, error } = await sb.from("payout_rules")
    .select("id,key,name,note,source_url,active,max_office_pct,big_added_cents,big_max_office_pct,flyer_office_pct").order("sort").order("name");
  return loaded(data as PayoutRule[] | null, error, "payout_rules");
});

export const payoutPlan = (classId: string) => readRows<PlanRow>("class_payout_plan", { p_class: classId });

export async function classPayees(classId: string): Promise<Loaded<Payee>> {
  const { sb } = await db();
  const { data, error } = await sb.from("class_payees").select("payee_role,pct").eq("class_id", classId);
  return loaded(data as Payee[] | null, error, "class_payees");
}

/** Money worked out for someone other than the rider whose name nobody has typed yet. */
export async function unnamedPayouts(classId: string): Promise<Loaded<OpenPayout>> {
  const { sb } = await db();
  const { data, error } = await sb.from("result_payouts").select("id,payee_role,amount_cents,results!inner(class_id,rider_name,horse_name,status)")
    .eq("results.class_id", classId).in("results.status", ["unofficial", "official", "corrected"])
    .is("payee_name", null).neq("payee_role", "rider").gt("amount_cents", 0).order("amount_cents", { ascending: false });
  return loaded(data as unknown as OpenPayout[] | null, error, "result_payouts");
}
