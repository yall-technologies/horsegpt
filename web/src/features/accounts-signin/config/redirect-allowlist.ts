import { SECURITY_PATH } from "../domain/account-care.ts";

// Copy of the Redirect URLs list in Supabase (HorseGPT APP > Authentication > URL Configuration).
// If an email link (password reset, sign-in) asks to come back to a host that is NOT on this list,
// Supabase silently sends the person to the Site URL instead, which is the holding page on horsegpt.com.
// That is how password reset broke twice on Dec 16. Keep this list and the Supabase list the same;
// tests/unit/auth-redirects.test.mjs fails if a host we serve the app on is not covered.
export const SUPABASE_REDIRECT_ALLOWLIST = [
  "https://horsegpt.com/**",
  "https://www.horsegpt.com/**",
  "https://admin.horsegpt.com/**",
  "https://horsegpt-web.vercel.app/**",
  "https://horsegpt-web-*-yall-technologies.vercel.app/**",
  "https://*-yall-technologies.vercel.app/**",
] as const;

// Supabase glob rules: "*" matches any run of characters except "." and "/"; "**" matches anything.
function globToRegExp(glob: string): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i] ?? "";
    if (c === "*" && glob[i + 1] === "*") { re += ".*"; i++; }
    else if (c === "*") re += "[^./]*";
    else re += c.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

export function redirectAllowed(url: string, list: readonly string[] = SUPABASE_REDIRECT_ALLOWLIST): boolean {
  return list.some((g) => globToRegExp(g).test(url));
}

// The address a reset email should send the person back to: the same host they asked from,
// so the one-time code and the browser's sign-in cookie stay together.
const backTo = (origin: string, page: string) => `${origin.replace(/\/+$/, "")}/auth/callback?next=${page}`;
export const resetRedirect = (origin: string) => backTo(origin, "/reset-password");
// The link that confirms a new sign-in email comes back to the page that shows which email is in use.
export const emailChangeRedirect = (origin: string) => backTo(origin, SECURITY_PATH);
