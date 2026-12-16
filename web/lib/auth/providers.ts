// Google and Apple sign-in. Off until the owner sets up each provider in Supabase and lists it in
// NEXT_PUBLIC_AUTH_PROVIDERS (for example "google,apple"). Unknown names are ignored.
export type OAuthProvider = "google" | "apple";
export const OAUTH_PROVIDERS: readonly OAuthProvider[] = ["google", "apple"];
export const OAUTH_LABELS: Record<OAuthProvider, string> = { google: "Continue with Google", apple: "Continue with Apple" };

export function enabledProviders(raw: string | undefined = process.env.NEXT_PUBLIC_AUTH_PROVIDERS): OAuthProvider[] {
  const want = new Set((raw ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean));
  return OAUTH_PROVIDERS.filter((p) => want.has(p));
}

// What Supabase sends back to /auth/callback when the sign-in was refused (for example our invite-only check).
export function oauthFailure(params: URLSearchParams): "not_invited" | "cancelled" | "failed" | null {
  const err = params.get("error");
  if (!err) return null;
  const text = `${params.get("error_code") ?? ""} ${params.get("error_description") ?? ""}`;
  if (/HG_INVITE|database error saving new user|signup.*not allowed|signups not allowed/i.test(text)) return "not_invited";
  if (err === "access_denied") return "cancelled";
  return "failed";
}
