// Auth cookies stay on the host that set them unless we name a parent domain.
// On horsegpt.com and its subdomains, scope the cookie to .horsegpt.com so a sign-in on
// www.horsegpt.com is also seen on admin.horsegpt.com. Localhost and Vercel preview hosts
// keep the default host-only cookie: a .horsegpt.com cookie would never be stored there.
export function requestHost(hostHeader: string | null | undefined): string {
  return (hostHeader ?? "").split(":")[0]?.toLowerCase() ?? "";
}

export function authCookieOptions(host: string): { domain: string; path: string; sameSite: "lax"; secure: boolean } | undefined {
  if (host === "horsegpt.com" || host.endsWith(".horsegpt.com")) {
    return { domain: ".horsegpt.com", path: "/", sameSite: "lax", secure: true };
  }
  return undefined;
}
