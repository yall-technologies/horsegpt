"use server";
import type { SaleDone } from "../domain/order-release";
import { saleStep } from "../services/sale-step";

export async function reportSaleProblem(_: SaleDone, form: FormData): Promise<SaleDone> {
  return saleStep("tradingpost_problem", { p_order: String(form.get("order") ?? ""), p_reason: String(form.get("reason") ?? "") },
    "Reported. The sale is on hold.");
}
