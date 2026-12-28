"use server";
import { requestIpHash } from "@features/crm/server";
import { db } from "@core/data/db";
import { maybe, text, ticked } from "@core/desk/form";
import { wrong, type DeskResult } from "@core/desk/result";
import { plainProblem, TRY_AGAIN } from "@core/desk/words";
import { supabaseService } from "@core/supabase/service";
import { EMAIL, MIN, oneBreak } from "../domain/site";
import { LEAD_WORDS, YOUNG_WRITER } from "../domain/words";

const SENT: DeskResult = { ok: true, message: "Sent. They'll get back to you." };

/** The contact form of a public website: anybody may use it, no sign-in. The age of somebody signed out can't be known, so the form asks under 18s to have a parent write; one who is signed in is refused. */
export async function sendLead(_: DeskResult, f: FormData): Promise<DeskResult> {
  // A box no person sees. Only a program fills it, and it is told all went well.
  if (text(f, "leave_empty")) return SENT;
  const name = text(f, "name"), phone = maybe(f, "phone"), email = maybe(f, "email"), message = oneBreak(text(f, "message"));
  if (name.length < MIN.name) return wrong("Type your name.");
  if (!phone && !email) return wrong("Add a phone number or an email so they can answer you.");
  if (email && !EMAIL.test(email)) return wrong("That email doesn't look right.");
  if (message.length < MIN.message) return wrong("Write your message.");
  const sb = supabaseService(), visitor = await requestIpHash();
  if (!sb || !visitor) return wrong(TRY_AGAIN);
  const { sb: member, userId } = await db();
  if (userId) {
    const young = await member.rpc("is_minor_account", { p_user: userId });
    if (young.error) return wrong(TRY_AGAIN);
    if (young.data === true) return wrong(YOUNG_WRITER);
  }
  const { error } = await sb.rpc("site_lead_add", { p_slug: text(f, "slug"), p: { name, phone, email, message, about: maybe(f, "about"), may_contact: ticked(f, "may_contact") }, p_visitor: visitor });
  if (!error) return SENT;
  console.error("site_lead_add", error.code, error.message);
  return wrong(plainProblem(error.message, LEAD_WORDS));
}
