/** Phone SMS OTP is the Day-1 default. PHONE_SIGNIN=0 turns it off for old email-only tests. */
export function phoneSignInDefault(env: Record<string, string | undefined> = process.env): boolean {
  return env.PHONE_SIGNIN !== "0";
}
