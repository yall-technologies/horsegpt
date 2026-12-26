"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { cashError } from "../domain/cash-words";
import type { CashState } from "../domain/cash-types";

const DONE: Readonly<Record<string, string>> = {
  declined: "You said no. They were told.",
  cancelled: "Called off. They were told.",
  paid_other_way: "Marked as paid. They were told.",
  remind: "They got a reminder.",
};

export async function answerRequest(_: CashState, form: FormData): Promise<CashState> {
  const answer = String(form.get("answer") ?? "");
  const { error } = await (await supabaseServer()).rpc("cash_request_answer", { p_request: String(form.get("request") ?? ""), p_answer: answer });
  if (error) return { error: cashError(error.message) };
  revalidatePath("/wallet");
  return { done: DONE[answer] ?? "Saved." };
}
