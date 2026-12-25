"use server";
import type { SaleDone } from "../domain/order-release";
import { saleStep } from "../services/sale-step";

export async function decideSale(_: SaleDone, form: FormData): Promise<SaleDone> {
  const release = form.get("decision") === "release";
  return saleStep("tradingpost_decide", { p_order: String(form.get("order") ?? ""), p_release: release, p_reason: String(form.get("reason") ?? "") },
    release ? "Released to the seller." : "Back with the buyer.");
}
