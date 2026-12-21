import "server-only";
import { supabaseService } from "@core/supabase/service";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Turnstile is required only when the setting is on and both keys are set. Local and CI stay open otherwise. */
export async function turnstileOk(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY ?? "";
  const site = process.env.TURNSTILE_SITE_KEY ?? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
  if (!secret || !site) return true;
  const sb = supabaseService();
  if (!sb) return true;
  const { data } = await sb.from("system_settings").select("value").eq("key", "turnstile_on").maybeSingle();
  if (data?.value !== true) return true;
  if (!token) return false;
  const body = new URLSearchParams({ secret, response: token });
  const res = await fetch(VERIFY_URL, { method: "POST", body });
  if (!res.ok) return false;
  const json = await res.json() as { success?: boolean };
  return json.success === true;
}
