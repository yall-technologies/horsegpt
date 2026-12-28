"use server";
import { db } from "@core/data/db";
import { forgetMyEntries } from "@/lib/data/events";
import { money } from "@/lib/events-core";
import { change } from "../data/call";
import { after } from "../services/after";
import { entryPages, id, LOST, say, slug, type FormResult } from "../domain/form";

export async function spendCreditAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event");
  if (!event) return say(false, LOST);
  const r = await change<number>("event_credit_use", { p_event: event });
  if (r.ok) forgetMyEntries((await db()).userId);
  return after(r, `Used ${money(r.ok ? r.id : 0)} of your credit.`, ...entryPages(slug(f)));
}
