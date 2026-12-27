"use server";
import { SAVE_FAILED } from "@core/data/db";
import { isUuid, LOST, TEXT } from "@core/forms/read";
import { BASKET_MAX_LINES, marketProblem } from "@features/marketplace";
import type { SendArgs, SendResult } from "../domain/booth-queue";
import { after, change } from "../data/call";

// A failure that says nothing about the sale itself: it is tried again later.
const UNSURE = new Set([SAVE_FAILED, "Sign in again to save.", marketProblem("HG_OFF")]);
const refusal = (error: string): SendResult => ({ ok: false, error, refused: !UNSURE.has(error) });

// Every line goes as the till had it. Nothing is dropped here: the database keeps a sale even when a product is gone.
const tillLine = (l: SendArgs["lines"][number]) => ({ variant: String(l.variant), qty: Number(l.qty), title: String(l.title).slice(0, TEXT.long), price_cents: Number(l.price_cents) });

/** The parts a CounterTop store adds, only what looks right. A bad one is left out, never the sale. */
const tillPart = (t: SendArgs["till"]) => (t ? {
  ...(isUuid(t.account?.id) ? { account: t.account.id } : {}), ...(isUuid(t.place) ? { place: t.place } : {}),
  ...(t.exempt ? { exempt: String(t.exempt).slice(0, TEXT.line) } : {}), tax_cents: Number(t.taxCents) || 0,
} : {});

/** Sends one booth sale. A sale already there under its key is handed back, not made again. */
export async function sendSale(s: SendArgs): Promise<SendResult> {
  if (!isUuid(s.shop) || !Array.isArray(s.lines)) return refusal(LOST);
  const r = await change<string>("shop_booth_sale", {
    p_shop: s.shop, p_key: String(s.key), p_lines: s.lines.slice(0, BASKET_MAX_LINES + 1).map(tillLine),
    p: { how: s.how, buyer: String(s.buyer).slice(0, TEXT.line), sold_at: String(s.soldAt).slice(0, TEXT.short), ...tillPart(s.till) },
  });
  if (!r.ok) return refusal(r.error);
  if (s.voided) {
    const undone = await change("shop_booth_undo", { p_order: r.id });
    // "Not found" means it was already taken back.
    if (!undone.ok && undone.error !== marketProblem("HG_NOT_FOUND")) return { ok: false, error: undone.error, refused: false };
  }
  after(r, "Sale saved.");
  return { ok: true, id: r.id };
}
