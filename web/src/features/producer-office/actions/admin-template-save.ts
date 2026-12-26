"use server";
import { requireProducerStaff } from "../data/admin-staff";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, num, on, said, text, TEXT, type OfficeResult } from "../domain/form";
import { classesFromRows } from "../domain/admin-template";

export async function adminTemplateSaveAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  await requireProducerStaff();
  const name = text(f, "name", TEXT.long);
  if (name.length < 2 || name.length > 80) return said(false, "Give the class list a name of 2 to 80 letters.");
  const classes = classesFromRows(num(f, "rows") ?? 0, (row, field) => text(f, `c${row}_${field}`));
  if (!classes.ok) return said(false, classes.error);
  const sort = num(f, "sort");
  const p = { name, about: text(f, "about", 300), classes: classes.value, active: on(f, "active"), ...(sort === null ? {} : { sort: Math.round(sort) }) };
  const saved = await change("event_template_save", { p_id: id(f, "id"), p, p_reason: text(f, "reason", TEXT.long) });
  return after(saved, "Class list saved.", null, "/admin/producer");
}
