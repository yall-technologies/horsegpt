// Sign-in and invite sign-up with a cell number and a texted code (Supabase phone OTP).
// The Admin switch phone_signin turns this on and off; texts go out through the provider set up in Supabase.

export type PhoneState = { error?: string; field?: string; sent?: string; sentAt?: number; fields?: Record<string, string>; under13?: boolean };

export const off = (): PhoneState => ({ error: "Signing in with a cell number isn't switched on yet. Use your email instead." });

export type AuthErr = { message?: string; code?: string; status?: number } | null;

export function sendProblem(e: AuthErr): string {
  const m = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (e?.status === 429 || /rate|too many|seconds/i.test(m)) return "We sent a lot of codes just now. Wait a minute, then try again.";
  if (/invalid.*phone|phone.*invalid/i.test(m)) return "That number can't get texts from us. Check it, or use your email instead.";
  if (/provider|sms.*(disabled|not enabled)|phone.*(disabled|not enabled)/i.test(m)) return "Texting codes isn't working right now. Use your email instead.";
  return "The code didn't send. Check your signal and try again.";
}
