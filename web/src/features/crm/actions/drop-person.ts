"use server";
import { redirect } from "next/navigation";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CRM_WORDS } from "../domain/words";

/** Takes somebody off the list, or puts them back with "back". Nothing of theirs is deleted. */
export async function dropPerson(_: DeskResult, f: FormData): Promise<DeskResult> {
  const person = id(f, "person"), page = id(f, "page"), back = text(f, "back") === "1";
  if (!person || !page) return STALE;
  const r = told(await send("crm_drop", { p_person: person, p_back: back }, CRM_WORDS), back ? "Back on your list." : "Taken off your list.", "/crm");
  // The list is where the change shows.
  if (r?.ok) redirect(back ? `/crm/person/${person}` : `/crm?page=${page}`);
  return r;
}
