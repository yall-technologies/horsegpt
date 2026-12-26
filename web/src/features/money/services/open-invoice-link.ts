import "server-only";
import { cache } from "react";
import { supabaseService } from "@core/supabase/service";
import { requestIpHash } from "@features/crm/server";
import { INVOICE } from "../config/invoice-limits";

export type LinkedInvoice = {
  kind: "invoice" | "estimate"; number: string | null; status: string; issued_on: string | null; due_on: string | null; paid_on: string | null; notes: string | null;
  barn: string | null; client: string | null; balance_cents: number; lines: { description: string; qty: number; unit_cents: number; amount_cents: number }[];
};

/** What a private invoice link shows, for anyone holding it. null: it doesn't work. "down": it couldn't be checked. The code is never logged. */
export const openInvoiceLink = cache(async (code: string): Promise<LinkedInvoice | null | "down"> => {
  if (code.length !== INVOICE.code || !/^[0-9a-f]+$/.test(code)) return null;
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("invoice_by_link", { p_code: code, p_visitor: (await requestIpHash()) ?? "unknown" });
  return error ? "down" : (data as LinkedInvoice | null);
});
