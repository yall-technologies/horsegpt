"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CRM_WORDS } from "../domain/words";

export async function keepPerson(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), member = id(f, "member");
  if (!page || !member) return STALE;
  const p = { member_id: member, stage: text(f, "stage"), source: text(f, "source") };
  return told(await send("crm_save", { p_page: page, p_person: null, p }, CRM_WORDS), "Kept on your list.", "/crm");
}
