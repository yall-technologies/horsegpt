"use server";
import { supabaseService } from "@core/supabase/service";
import { requestIpHash } from "@features/crm/server";

const CONTACT_MIN = 5;
const CONTACT_MAX = 200;
const HOUSE_RADIX = 36;
const HOUSE_CODE_END = 10;

export async function joinWaitlist(form: FormData): Promise<string> {
  const contact = String(form.get("contact") ?? "").trim();
  if (contact.length < CONTACT_MIN || contact.length > CONTACT_MAX) return "Type an email or cell number.";
  const sb = supabaseService();
  if (!sb) return "Waitlist is not available right now.";
  const { data: open } = await sb.rpc("waitlist_try", { p_visitor: await requestIpHash() });
  if (open !== true) return "That's enough tries for today. Try again tomorrow.";
  const house = `house${Math.random().toString(HOUSE_RADIX).slice(2, HOUSE_CODE_END)}`;
  const { error } = await sb.rpc("save_waitlist_lead", { p_contact: contact, p_house: house });
  if (error) return "Could not save the waitlist row. Try again.";
  return "You are on the waitlist. Keep this house code until your invite arrives.";
}
