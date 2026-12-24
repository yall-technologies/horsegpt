"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type RetryState = { error: string } | null;

const SAID: Readonly<Record<string, string>> = {
  locked: "Payouts are locked right now, so it can't be sent yet. The money is still yours.",
  too_many: "You've used today's tries for this payout. Try again tomorrow, or write to support.",
  not_failed: "This payout is already on its way.",
  not_found: "We couldn't find that payout.",
};

/** Puts a failed payout back in line. */
export async function retryPayoutAction(_: RetryState, form: FormData): Promise<RetryState> {
  if (!(await getMe())) return { error: "Sign in first." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("payout_retry", { p_payout: String(form.get("id") ?? "") });
  if (error) return { error: "That didn't save. Try again." };
  if (data !== "asked") return { error: SAID[String(data)] ?? "That didn't save. Try again." };
  revalidatePath("/wallet");
  return null;
}
