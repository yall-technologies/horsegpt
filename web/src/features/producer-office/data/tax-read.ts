import "server-only";
import { readRows } from "./call";

export type TaxRow = { payee_name: string; payee_profile_id: string | null; paid_cents: number | string; checks: number; shows: number; over: boolean };
export const taxList = (year: number) => readRows<TaxRow>("payout_tax_list", { p_year: year });
