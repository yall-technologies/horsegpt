"use server";
import { supabaseService } from "@core/supabase/service";

const CONTACT_MIN = 5;
const HOUSE_RADIX = 36;
const HOUSE_CODE_END = 10;

export async function joinWaitlist(form: FormData): Promise<string> {
  const contact = String(form.get("contact") ?? "").trim();
  if (contact.length < CONTACT_MIN) return "Type an email or cell number.";
  const sb = supabaseService();
  if (!sb) return "Waitlist is not available right now.";
  const house = `house${Math.random().toString(HOUSE_RADIX).slice(2, HOUSE_CODE_END)}`;
  const { error } = await sb.from("invite_waitlist").insert({ house_code: house, status: "waiting" });
  if (error) return "Could not save the waitlist row. Try again.";
  return "You are on the waitlist. Keep this house code until your invite arrives.";
}
