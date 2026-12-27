"use server";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { receiptRead } from "../services/receipt-read";
import { idsIn, text } from "../domain/form";
import type { ReceiptStart } from "../domain/receipt";
import { WORDS } from "../config/money-limits";

/** Reads an uploaded receipt photo into the boxes of a new expense. It never saves anything. */
export async function receiptReadAction(f: FormData): Promise<{ ok: boolean; message: string; start?: ReceiptStart; check?: string[] }> {
  const { userId } = await db();
  if (!userId) return { ok: false, message: "Sign in again." };
  try {
    const r = await receiptRead(userId, text(f, "path", WORDS.notes), todayIn(await getTz()), idsIn(f, "category"));
    if (!r.fields) return { ok: false, message: r.message };
    return { ok: true, message: "Filled in from the receipt. Check the boxes, then save.", ...r.fields };
  } catch (e) {
    console.error("[money] receipt read:", e instanceof Error ? e.message : e);
    return { ok: false, message: "I couldn't read that receipt. You can type it in." };
  }
}
