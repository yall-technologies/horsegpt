import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { gateConfig, testerGate } from "@features/accounts-signin";

// Keeps the sign-in session fresh and sends signed-out visitors to the sign-in page.
const PUBLIC = [/^\/$/, /^\/sign-in/, /^\/forgot-password$/, /^\/auth\/callback$/, /^\/join\//, /^\/offline$/, /^\/help(\/install)?$/, /^\/privacy$/, /^\/terms$/, /^\/legal(\/|$)/, /^\/\.well-known\//, /^\/sw\.js$/, /^\/invite-only$/,
  // StatBook public event results pages (share links); the database decides which are public.
  /^\/r\/[a-z0-9-]{4,80}$/,
  // Corral visitor pages (people, pages, groups) and My Horses public cards, lent cards and horse search;
  // each page reads only the public door views, which hold back anything not Public, minors and closed accounts.
  /^\/p\//, /^\/horse\/(card|m|find)(\/|$)/,
  // Key health check: open for tests everywhere except production (the route itself also 404s there).
  ...(process.env.VERCEL_ENV === "production" ? [] : [/^\/api\/health\/keys$/])];

// In production only these hosts show the site; Vercel's extra addresses (they carry the team name) get a plain 404.
// Previews keep their own addresses (they are behind Vercel sign-in).
const PROD_HOSTS = new Set(["horsegpt.com", "www.horsegpt.com", "horsegpt-web.vercel.app"]);

export async function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").split(":")[0]?.toLowerCase() ?? "";
  if (process.env.VERCEL_ENV === "production" && !PROD_HOSTS.has(host)) return new NextResponse("Not found", { status: 404 });
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // getClaims checks the sign-in token locally with the project's public signing key (and refreshes it when
  // it has run out), so a page load no longer waits on a round trip to the sign-in server (load test Dec 16).
  const { data: c } = await sb.auth.getClaims();
  const claims = c?.claims;
  const data = { user: claims?.sub ? { id: claims.sub, email: (claims.email as string | undefined) ?? "", phone: (claims.phone as string | undefined) ?? "" } : null };
  const path = request.nextUrl.pathname;
  if (!data.user && !PUBLIC.some((r) => r.test(path)) && !path.startsWith("/api/")) {
    const to = request.nextUrl.clone();
    to.pathname = "/sign-in";
    to.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(to);
  }
  // Private test (TESTER_MODE=1): signed-in people who aren't named testers only see /invite-only.
  const gate = testerGate(gateConfig(process.env), data.user, path);
  if (gate === "api") return NextResponse.json({ error: "This test is invite-only." }, { status: 403 });
  if (gate === "page") {
    const to = request.nextUrl.clone();
    to.pathname = "/invite-only";
    to.search = "";
    const out = NextResponse.redirect(to);
    for (const c of response.cookies.getAll()) out.cookies.set(c);
    return out;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|logo-|apple-touch-icon|manifest|robots|sw\\.js|\\.well-known/).*)"],
};
