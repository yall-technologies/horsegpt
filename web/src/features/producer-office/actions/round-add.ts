"use server";
import { change } from "../data/call";
import { cents, id, LOST, num, said, text, type OfficeResult } from "../domain/form";
import { ROUND_WORDS } from "../domain/round-kinds";
import { after } from "../services/after";

/** Adds a go, a short go, the average or a side pot to a first class, or lets another class use its runs. */
export async function addRoundAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const cls = id(f, "class"), as = text(f, "as");
  if (!cls || !(as in ROUND_WORDS)) return said(false, LOST);
  const p: Record<string, unknown> = { as };
  if (as === "carryover") {
    p.use_class = id(f, "use_class");
    if (!p.use_class) return said(false, "Pick the class that uses these runs.");
  } else {
    const share = num(f, "share_pct");
    if (text(f, "share_pct") && (share === null || share < 0 || share > 100)) return said(false, "The share of the purse should be a percent from 0 to 100.");
    p.share_pct = share ?? 0;
  }
  if (as === "short_go") {
    const top = num(f, "top");
    if (top === null || !Number.isInteger(top) || top < 1) return said(false, "Type how many come back.");
    p.top = top;
  }
  if (as === "sidepot") {
    const money = (k: string) => (text(f, k) ? cents(f, k) : 0);
    const fee = money("fee"), office = money("office_fee"), added = money("added");
    if (fee === null || office === null || added === null || fee < 0 || office < 0 || added < 0) return said(false, "Fees and added money should be dollar amounts.");
    if (office > fee) return said(false, "The office charge can't be more than the entry fee.");
    Object.assign(p, { fee_cents: fee, office_cents: office, added_cents: added });
  }
  return after(await change("class_add_round", { p_class: cls, p }), "Added.", id(f, "event"));
}
