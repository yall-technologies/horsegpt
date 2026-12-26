"use server";
import { redirect } from "next/navigation";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CRM_WORDS } from "../domain/words";

export async function dropPerson(_: DeskResult, f: FormData): Promise<DeskResult> {
  const person = id(f, "person"), page = id(f, "page");
  if (!person || !page) return STALE;
  const r = told(await send("crm_drop", { p_person: person }, CRM_WORDS), "Taken off your list.", "/crm");
  // Their screen is gone now, so go back to the list.
  if (r?.ok) redirect(`/crm?page=${page}`);
  return r;
}
