"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { isState } from "@/lib/states";

// Phone-first sign-up (Kinnon 2026-12-16). Only active when PHONE_SIGNUP=on (set after the Twilio Verify keys are in Supabase).
export type PhoneState = { step?: "code"; phone?: string; error?: string; field?: string; fields?: Record<string, string> };

export async function phoneSignupOn() {
  return process.env.PHONE_SIGNUP === "on";
}

/** US numbers by default: "(555) 123-4567" -> "+15551234567". Returns null if it doesn't look like a cell number. */
export async function toE164(raw: string): Promise<string | null> {
  const d = raw.replace(/[^0-9+]/g, "");
  if (/^\+[1-9][0-9]{7,14}$/.test(d)) return d;
  const digits = d.replace(/\D/g, "");
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  return null;
}

export async function phoneStep(prev: PhoneState, form: FormData): Promise<PhoneState> {
  if (process.env.PHONE_SIGNUP !== "on") return { error: "Phone sign-up isn't turned on yet. Use your email for now." };
  const code = String(form.get("code") ?? "");
  const sb = await supabaseServer();

  if (prev.step === "code" && prev.phone) {
    const token = String(form.get("token") ?? "").replace(/\D/g, "");
    if (!/^[0-9]{4,8}$/.test(token)) return { ...prev, error: "Type the code from the text message.", field: "token" };
    const { error } = await sb.auth.verifyOtp({ phone: prev.phone, token, type: "sms" });
    if (error) return { ...prev, error: "That code didn't work. Check it, or send a new one.", field: "token" };
    redirect("/account?welcome=1&add_email=1");
  }

  const first = String(form.get("first_name") ?? "").trim();
  const last = String(form.get("last_name") ?? "").trim();
  const state = String(form.get("state") ?? "");
  const rawPhone = String(form.get("phone") ?? "");
  const fields = { first_name: first, last_name: last, state, phone: rawPhone };
  if (!first || !last) return { error: "Type your first and last name.", field: first ? "last_name" : "first_name", fields };
  if (first.length > 60 || last.length > 60) return { error: "Names can be up to 60 letters.", field: "first_name", fields };
  if (state && !isState(state)) return { error: "Pick your state from the list.", field: "state", fields };
  const phone = await toE164(rawPhone);
  if (!phone) return { error: "Type the cell number this invite was sent to.", field: "phone", fields };

  const { data: status } = await sb.rpc("invite_status", { p_code: code });
  if (status !== "ok") return { error: "This invite link is used, expired or turned off. Ask the person who invited you for a new one.", fields };

  // The sign-up rule in the database checks the invite against this number (invitee_phone_hash) and refuses a mismatch.
  const { error } = await sb.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: true, channel: "sms",
      data: { invite_code: code, first_name: first, last_name: last, residence_state: state || null } },
  });
  if (error) {
    if (/HG_INVITE_EMAIL|different/i.test(error.message)) return { error: "This invite was sent to a different number or email. Use that one, or ask for a new invite.", field: "phone", fields };
    if (/rate|too many/i.test(error.message)) return { error: "Too many codes sent. Wait a minute and try again.", fields };
    return { error: "We couldn't send a text code. Check the number and try again.", field: "phone", fields };
  }
  return { step: "code", phone, fields };
}
