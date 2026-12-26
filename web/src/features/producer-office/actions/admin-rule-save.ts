"use server";
import { requireProducerStaff } from "../data/admin-staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { cents, id, said, text, TEXT, type OfficeResult } from "../domain/form";
import { ruleFromTyped } from "../domain/admin-rule";

export async function adminRuleSaveAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  await requireProducerStaff();
  const rule = ruleFromTyped((name) => text(f, name, TEXT.body * 4), cents(f, "big_added"));
  if (!rule.ok) return said(false, rule.error);
  const saved = await change("payout_rule_save", { p_id: id(f, "id"), p: rule.value, p_reason: text(f, "reason", TEXT.long) });
  return after(saved, "Payout rule saved.", null, "/admin/producer");
}
