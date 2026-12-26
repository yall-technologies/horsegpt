"use server";
import { SAVE_FAILED } from "@core/data/db";
import { cleanBasket } from "../domain/basket-rules";
import { isUuid, LOST, TEXT } from "../domain/form";
import { marketProblem } from "../domain/problems";
import type { SendArgs, SendResult } from "../domain/booth-queue";
import { change } from "../data/call";
import { after } from "../services/after";

// A failure that says nothing about the sale itself: it is tried again later.
const UNSURE = new Set([SAVE_FAILED, "Sign in again to save."]);
const refusal = (error: string): SendResult => ({ ok: false, error, refused: !UNSURE.has(error) });

/** Sends one booth sale. A sale already there under its key is handed back, not made again. */
export async function sendSale(s: SendArgs): Promise<SendResult> {
  if (!isUuid(s.shop)) return refusal(LOST);
  const r = await change<string>("shop_booth_sale", {
    p_shop: s.shop, p_key: String(s.key), p_lines: cleanBasket(s.lines),
    p: { how: s.how, buyer: String(s.buyer).slice(0, TEXT.line), sold_at: String(s.soldAt).slice(0, TEXT.short) },
  });
  if (!r.ok) return refusal(r.error);
  if (s.voided) {
    const undone = await change("shop_booth_undo", { p_order: r.id });
    // "Not found" means it was already taken back.
    if (!undone.ok && undone.error !== marketProblem("HG_NOT_FOUND")) return { ok: false, error: undone.error, refused: false };
  }
  after(r, "Sale saved.", "/pos", "/shop/manage");
  return { ok: true, id: r.id };
}
