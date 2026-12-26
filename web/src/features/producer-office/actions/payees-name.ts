"use server";
import { change } from "../data/call";
import { id, LOST, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function namePayoutAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const payout = id(f, "payout"), name = text(f, "name");
  if (!payout) return said(false, LOST);
  if (!name) return said(false, "Type who gets this money first.");
  return after(await change("payout_name_save", { p_payout: payout, p_name: name }), "Name saved.", id(f, "event"));
}
