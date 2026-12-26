"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { sendRefund, type RefundJob } from "@features/plans-billing/server";
import { parseDollars } from "@/lib/community";
import { refundRefused } from "../domain/refund-refused";
import { adminReason } from "./admin-reason";
import type { FormState } from "../components/reason-form";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SAID = {
  succeeded: { done: "Refunded. The member has a note about it, and the bank usually shows it in 5 to 10 days." },
  pending: { done: "Stripe has the refund and is working on it. This page shows when it is done." },
  failed: { error: "Stripe said no to this refund, so nothing was sent back." },
  canceled: { error: "Stripe stopped this refund, so nothing was sent back." },
  unknown: { error: "Stripe didn't answer, so we don't know yet if it went through. Reload the page and press Check again. It can't pay twice." },
} as const;

/** Gives money back from the admin screen, or asks Stripe again about a refund that got no answer. */
export async function refundAction(_: FormState, f: FormData): Promise<FormState> {
  const ok = await adminReason(f);
  if ("error" in ok) return ok;
  const id = String(f.get("id") ?? ""), open = String(f.get("open") ?? "");
  const cents = parseDollars(String(f.get("amount") ?? ""));
  if (!UUID.test(open || id)) return { error: "Reload the page and try again." };
  if (!open && !cents) return { error: "Type how much to give back, like 20 or 20.00." };
  const sb = await supabaseServer();
  const job = open
    ? await sb.rpc("admin_refund_again", { p_refund: open, p_reason: ok.reason })
    : await sb.rpc("admin_start_refund", { p_kind: String(f.get("kind") ?? ""), p_id: id, p_amount_cents: cents, p_reason: ok.reason });
  const row = (job.data as RefundJob[] | null)?.[0];
  if (job.error || !row) return { error: refundRefused(job.error?.message ?? "") };
  const { answer, why } = await sendRefund(row);
  revalidatePath("/admin/members", "layout");
  const said = SAID[answer === "unknown" ? "unknown" : answer.status];
  return "error" in said && why && answer !== "unknown" ? { error: `${said.error} Stripe's reason: ${why}` } : said;
}
