"use server";
import { supabaseService } from "@core/supabase/service";

const CONTACT_MIN = 5;
const NOT_A_CONTACT = "22023";
const HOUSE_RADIX = 36;
const HOUSE_CODE_END = 10;

export async function joinWaitlist(form: FormData): Promise<string> {
  const contact = String(form.get("contact") ?? "").trim();
  if (contact.length < CONTACT_MIN) return "Type an email or cell number.";
  const sb = supabaseService();
  if (!sb) return "Waitlist is not available right now.";
  const house = `house${Math.random().toString(HOUSE_RADIX).slice(2, HOUSE_CODE_END)}`;
  const { error } = await sb.rpc("save_waitlist_lead", { p_contact: contact, p_house: house });
  if (error?.code === NOT_A_CONTACT) return "That doesn't look like an email or a cell number. Check it and try again.";
  if (error) return "It wasn't saved. Check your signal and try again.";
  return "You are on the waitlist. We will write to you when a seat opens.";
}
