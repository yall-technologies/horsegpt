import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { gateConfig, testerGate } from "@features/accounts-signin";
import { openResultsPath } from "@features/results-standings";
import { ownAddress, ownAddressStep } from "@features/yallsify";
import {
  ADMIN_HOST,
  MEMBER_HOSTS,
  PROD_HOSTS,
  adminHostAllows,
  isProductAdminPath,
  adminHostRedirectForMemberHost,
  memberHostBlocksStudio,
  pathForHost,
  studioPathForHost,
  verticalPackForHost,
} from "@core/hosts";
import { schedulerCall } from "@core/jobs/schedule";
import { movedTo } from "@core/config/moved-screens";
import { NO_SEARCH, isSearchPage } from "@core/config/search-pages";
import { readLiveFlag } from "@core/policy/live-flag";
import { authCookieOptions, requestHost } from "@core/supabase/cookie-options";
import { siteAtAddress } from "@core/supabase/site-at-address";
import { rewriteAtHandlePath } from "@core/graph/canonical-slugs";
import { contentPolicy } from "@core/net/content-policy";

// Keeps the sign-in session fresh and sends signed-out visitors to the sign-in page.
const PUBLIC = [/^\/$/, /^\/sign-in/, /^\/forgot-password$/, /^\/auth\/callback$/, /^\/join\//, /^\/claim\//, /^\/tag\//, /^\/card\//, /^\/paper\//, /^\/offline$/, /^\/help(\/install)?$/, /^\/privacy$/, /^\/terms$/, /^\/legal(\/|$)/, /^\/\.well-known\//, /^\/sw\.js$/, /^\/invite-only$/, /^\/q\/[a-z0-9]{8}$/i, /^\/sites\/[a-z0-9-]{3,40}$/,
  /^\/api\/health$/, /^\/api\/og$/,
  // Key health check: open for tests everywhere except production (the route itself also 404s there).
  ...(process.env.VERCEL_ENV === "production" ? [] : [/^\/api\/health\/keys$/])];
// API addresses that stay open without a member session. Each one checks its own secret, signature or token.
// Every address in web/vercel.json must be here too (tests/unit/scheduled-routes.test.mjs).
const PUBLIC_API = [/^\/api\/stripe\/webhook$/, /^\/api\/webhooks\/stripe$/, /^\/api\/cron\/(reminders|rulebook|papers|jobs)$/, /^\/api\/push\/send$/, /^\/api\/calendar-feed\//, /^\/api\/care-share\//, /^\/api\/v1\/chat$/, /^\/api\/health$/, /^\/api\/og$/,
  ...(process.env.VERCEL_ENV === "production" ? [] : [/^\/api\/health\/keys$/])];

/** Next reads the one-time code from the request's own copy of the policy and puts it on every script it writes. */
function carryPolicy(request: NextRequest, path: string): string {
  const code = btoa(crypto.randomUUID());
  const policy = contentPolicy({ path, code, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, development: process.env.NODE_ENV === "development" });
  request.headers.set("x-nonce", code);
  request.headers.set("content-security-policy", policy);
  return policy;
}

export async function proxy(request: NextRequest) {
  const host = requestHost(request.headers.get("host"));
  // The scheduler may call on the build's own address. Its key lets it through; nobody else gets in there.
  const scheduler = schedulerCall(request.nextUrl.pathname, request.headers.get("authorization"));
  if (process.env.VERCEL_ENV === "production" && !PROD_HOSTS.has(host) && !scheduler) {
    // A ranch's own web address shows its public website and nothing else. It never carries a sign-in.
    const step = ownAddressStep(await siteAtAddress(ownAddress(host)), request.nextUrl.pathname);
    if (!step) return new NextResponse("Not found", { status: 404 });
    if ("go" in step) return NextResponse.redirect(`${step.go}${request.nextUrl.search}`);
    const policy = carryPolicy(request, step.show);
    const shown = NextResponse.rewrite(new URL(`${step.show}${request.nextUrl.search}`, request.url), { request });
    shown.headers.set("x-robots-tag", NO_SEARCH);
    shown.headers.set("content-security-policy", policy);
    return shown;
  }
  const pack = verticalPackForHost(host);
  const path = pathForHost(host, request.nextUrl.pathname);
  const studioRewrite = studioPathForHost(host, request.nextUrl.pathname);
  const atHandleRewrite = studioRewrite ? null : rewriteAtHandlePath(request.nextUrl.pathname);
  const redirectEnabled = process.env.VERCEL_ENV === "production" || process.env.ADMIN_HOST_REDIRECT === "1";
  const memberToAdmin = isProductAdminPath(request.nextUrl.pathname) ? adminHostRedirectForMemberHost(host, request.nextUrl.pathname, redirectEnabled) : adminHostRedirectForMemberHost(host, request.nextUrl.pathname, redirectEnabled);
  if (memberToAdmin) {
    const to = new URL(memberToAdmin);
    to.search = request.nextUrl.search;
    return NextResponse.redirect(to);
  }
  if (memberHostBlocksStudio(host, request.nextUrl.pathname)) {
    const to = request.nextUrl.clone();
    if (redirectEnabled) {
      to.host = ADMIN_HOST;
      to.protocol = "https:";
      to.pathname = request.nextUrl.pathname.replace(/^\/studio/, "/admin");
    } else {
      to.pathname = "/admin";
      to.search = "";
    }
    return NextResponse.redirect(to);
  }
  // Member pages and member /api/* routes must not render or answer on the admin host.
  if (host === ADMIN_HOST && !adminHostAllows(request.nextUrl.pathname)) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const to = request.nextUrl.clone();
    to.pathname = "/admin";
    to.search = "";
    return NextResponse.redirect(to);
  }
  // A screen built twice opens the one that already existed. The redirect is temporary, so an undo takes effect at once.
  const moved = movedTo(request.nextUrl.pathname);
  if (moved) {
    const to = request.nextUrl.clone();
    to.pathname = moved;
    return NextResponse.redirect(to);
  }
  const cookieOptions = authCookieOptions(host);
  const rewriteTarget = studioRewrite ?? atHandleRewrite;
  // Search engines stay out of every page, except the public ones once an admin turns the switch on.
  const listed = MEMBER_HOSTS.has(host) && isSearchPage(path) && (await readLiveFlag("seo_indexing_enabled"));
  const policy = carryPolicy(request, rewriteTarget ?? path);
  const pass = () => {
    const to = new URL(rewriteTarget ?? request.url, request.url);
    if (rewriteTarget) to.search = request.nextUrl.search;
    const out = rewriteTarget ? NextResponse.rewrite(to, { request }) : NextResponse.next({ request });
    if (!listed) out.headers.set("x-robots-tag", NO_SEARCH);
    out.headers.set("content-security-policy", policy);
    return out;
  };
  let response = pass();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;
  const sb = createServerClient(url, key, {
    ...(cookieOptions ? { cookieOptions } : {}),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = pass();
        for (const { name, value, options } of list) response.cookies.set(name, value, { ...options, ...cookieOptions });
      },
    },
  });
  // getClaims checks the sign-in token locally with the project's public signing key (and refreshes it when
  // it has run out), so a page load no longer waits on a round trip to the sign-in server (load test Dec 16).
  const { data: c } = await sb.auth.getClaims();
  const claims = c?.claims;
  const data = { user: claims?.sub ? { id: claims.sub, email: (claims.email as string | undefined) ?? "", phone: (claims.phone as string | undefined) ?? "" } : null };
  // A shared results link opens a slim page for somebody without an account, once an admin turns that on.
  const openResults = data.user ? null : openResultsPath(path);
  if (openResults && (await readLiveFlag("results_public_pages"))) {
    const out = NextResponse.rewrite(new URL(openResults, request.url), { request });
    out.headers.set("x-robots-tag", NO_SEARCH);
    out.headers.set("content-security-policy", policy);
    return out;
  }
  if (!data.user && !PUBLIC.some((r) => r.test(path)) && !path.startsWith("/api/")) {
    const to = request.nextUrl.clone();
    to.pathname = "/sign-in";
    to.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(to);
  }
  // Member /api/* used to skip the page redirect and rely on each handler. Signed-out callers now get 401 here too.
  if (!data.user && path.startsWith("/api/") && !PUBLIC_API.some((r) => r.test(path))) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  // Private test (TESTER_MODE=1): signed-in people who aren't named testers only see /invite-only.
  const gate = testerGate(gateConfig(process.env), data.user, path);
  if (gate === "api") return NextResponse.json({ error: "This test is invite-only." }, { status: 403 });
  if (gate === "page") {
    const to = request.nextUrl.clone();
    to.pathname = "/invite-only";
    to.search = "";
    const out = NextResponse.redirect(to);
    for (const cookie of response.cookies.getAll()) out.cookies.set(cookie);
    return out;
  }
  response.headers.set("x-horsegpt-pack", pack);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|logo-|apple-touch-icon|manifest|robots|sitemap\\.xml|sw\\.js|\\.well-known/).*)"],
};
