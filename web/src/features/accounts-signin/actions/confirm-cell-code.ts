"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { cleanCode, isE164 } from "../domain/phone";
import { CellState, off } from "../domain/cell-actions-shared";
import { phoneSignInOn } from "./phone-sign-in-on";

const BARE_6 = 6;
export async function confirmCellCode(_: CellState, f: FormData): Promise<CellState> {
  if (!(await phoneSignInOn())) return off();
  const phone = String(f.get("sent") ?? "");
  const code = cleanCode(String(f.get("code") ?? ""));
  const keep = { sent: phone, sentAt: Number(f.get("sentAt") ?? 0) || undefined };
  if (!isE164(phone)) return { error: "Start again: type your number and send a new code." };
  if (code.length !== BARE_6) return { ...keep, error: "Type all 6 numbers from the text.", field: "code" };
  const sb = await supabaseServer();
  const { error } = await sb.auth.verifyOtp({ phone, token: code, type: "phone_change" });
  if (error) {
    const m = `${error.code ?? ""} ${error.message}`;
    if (/already|exists|registered|taken|HG_PHONE_TAKEN|duplicate/i.test(m)) return { error: "That number already has an account.", field: "phone" };
    if (error.status === 429 || /rate|too many/i.test(m)) return { ...keep, error: "Too many tries. Wait a minute, then send a new code.", field: "code" };
    return { ...keep, error: "That code is wrong or has expired. Check the text, or send a new code.", field: "code" };
  }
  revalidatePath("/account");
  return { done: phone };
}
