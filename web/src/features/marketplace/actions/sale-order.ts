"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { saleRefusal } from "../domain/order-release";

export type SaleDone = { ok: boolean; message: string } | null;
const FAILED = "That didn't save. Check your signal and try again.";

async function run(fn: string, args: Record<string, unknown>, done: string): Promise<SaleDone> {
  if (!(await getMe())) return { ok: false, message: "Sign in again first." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc(fn, args);
  if (error) return { ok: false, message: saleRefusal(error.message) ?? FAILED };
  revalidatePath("/market/mine");
  return { ok: true, message: done };
}

export async function releaseSale(_: SaleDone, form: FormData): Promise<SaleDone> {
  return run("tradingpost_release", { p_order: String(form.get("order") ?? "") }, "Released. The seller can be paid now.");
}

export async function reportSaleProblem(_: SaleDone, form: FormData): Promise<SaleDone> {
  return run("tradingpost_problem", { p_order: String(form.get("order") ?? ""), p_reason: String(form.get("reason") ?? "") },
    "Reported. The sale is on hold.");
}

export async function decideSale(_: SaleDone, form: FormData): Promise<SaleDone> {
  const release = form.get("decision") === "release";
  return run("tradingpost_decide", { p_order: String(form.get("order") ?? ""), p_release: release, p_reason: String(form.get("reason") ?? "") },
    release ? "Released to the seller." : "Back with the buyer.");
}
