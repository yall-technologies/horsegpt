"use server";
import { change } from "../data/call";
import { id, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function templateUseAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const event = id(f, "event");
  const template = id(f, "template");
  if (!event || !template) return said(false, "Pick a class list.");
  const r = await change<number>("event_use_template", { p_event: event, p_template: template });
  return after(r, "Classes added. Fill in the fees for each one.", event);
}
