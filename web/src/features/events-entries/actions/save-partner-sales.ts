"use server";
import { money } from "@/lib/events-core";
import { requireStaff } from "../data/staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { cents, id, LOST, say, text, type FormResult } from "../domain/form";

const PAGE = "/admin/events";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function savePartnerSalesAction(_: FormResult, f: FormData): Promise<FormResult> {
  await requireStaff();
  const partner = id(f, "partner"), month = text(f, "month"), sales = cents(f, "sales");
  if (!partner) return say(false, LOST);
  if (!MONTH.test(month)) return say(false, "Pick the month.");
  if (sales == null) return say(false, "Type the sales in dollars.");
  const r = await change<number>("admin_video_sales_save", { p_partner: partner, p_month: `${month}-01`, p_sales_cents: sales });
  return after(r, r.ok ? `Month saved. Our share is ${money(r.id)}.` : "", PAGE);
}
