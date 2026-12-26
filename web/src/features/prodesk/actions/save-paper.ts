"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { PRO_WORDS } from "../domain/words";

export async function savePaper(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page");
  if (!page) return STALE;
  const p = { horse_id: id(f, "horse_id"), visit_id: id(f, "visit_id"), kind: text(f, "kind"), number: maybe(f, "number"), lab: maybe(f, "lab"), result: maybe(f, "result"), issued_on: text(f, "issued_on"), expires_on: maybe(f, "expires_on") };
  if (!p.horse_id) return wrong("Pick the horse.");
  if (!p.issued_on) return wrong("Pick the day it was issued.");
  if (p.expires_on && p.expires_on < p.issued_on) return wrong("The day it runs out can't be before the day it was issued.");
  return told(await send("pro_paper_save", { p_page: page, p }, PRO_WORDS), "Paper saved.", "/pro");
}
