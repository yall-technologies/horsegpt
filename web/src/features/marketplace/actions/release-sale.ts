"use server";
import type { SaleDone } from "../domain/order-release";
import { saleStep } from "../services/sale-step";

export async function releaseSale(_: SaleDone, form: FormData): Promise<SaleDone> {
  return saleStep("tradingpost_release", { p_order: String(form.get("order") ?? "") }, "Released. The seller can be paid now.");
}
