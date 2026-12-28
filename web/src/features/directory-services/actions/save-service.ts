"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { boxes, money, text, whole } from "../domain/form-parts";
import { putOnPage } from "../data/save-page";

export const saveService: BizAction = async (_, f) => {
  const page = text(f, "page"), from = money(f, "price"), to = money(f, "price_to");
  if (!isId(page)) return STALE;
  if (!from.ok) return no(from.error);
  if (!to.ok) return no(to.error);
  if (to.value !== null && (from.value === null || to.value < from.value)) return no("The higher price has to be more than the first one.");
  return told(await putOnPage(page, "service", { ...boxes(f, ["id", "name", "details", "unit", "offer"]), price_cents: from.value, price_to_cents: to.value, sort: whole(f, "sort") }), "Saved.");
};
