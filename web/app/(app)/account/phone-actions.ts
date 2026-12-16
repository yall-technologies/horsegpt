"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { cleanCode, isE164, normalizePhone } from "@/lib/auth/phone";

// Add or change the cell number on your account (PHONE_SIGNIN=1). A code is texted to the new number;
// the number only changes once the code is typed in. One account per number.
export type CellState = { error?: string; field?: string; sent?: string; sentAt?: number; done?: string; fields?: Record<string, string> };

const on = () => process.env.PHONE_SIGNIN === "1";
const off = (): CellState => ({ error: "Cell numbers aren't switched on yet." });

export async function sendCellCode(_: CellState, f: FormData): Promise<CellState> {
  if (!on()) return off();
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const country = String(f.get("country") ?? "US");
  const typed = String(f.get("phone") ?? "");
  const n = normalizePhone(typed, country);
  if (!n.ok) return { error: n.error, field: "phone", fields: { phone: typed, country } };
  const sb = await supabaseServer();
  const { error } = await sb.auth.updateUser({ phone: n.e164 });
  if (error) {
    const m = `${error.code ?? ""} ${error.message}`;
    if (/already|exists|registered|taken|HG_PHONE_TAKEN|duplicate/i.test(m)) return { error: "That number already has an account.", field: "phone", fields: { phone: typed, country } };
    if (error.status === 429 || /rate|too many|seconds/i.test(m)) return { error: "We sent a lot of codes just now. Wait a minute, then try again.", field: "phone", fields: { phone: typed, country } };
    return { error: "The code didn't send. Check the number and your signal, then try again.", field: "phone", fields: { phone: typed, country } };
  }
  return { sent: n.e164, sentAt: Date.now(), fields: { phone: typed, country } };
}

export async function confirmCellCode(_: CellState, f: FormData): Promise<CellState> {
  if (!on()) return off();
  const phone = String(f.get("sent") ?? "");
  const code = cleanCode(String(f.get("code") ?? ""));
  const keep = { sent: phone, sentAt: Number(f.get("sentAt") ?? 0) || undefined };
  if (!isE164(phone)) return { error: "Start again: type your number and send a new code." };
  if (code.length !== 6) return { ...keep, error: "Type all 6 numbers from the text.", field: "code" };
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
