import { NextResponse, type NextRequest } from "next/server";

// Holding page: only the home page and the privacy page are open. Every other address goes to the home page.
const OPEN = [/^\/$/, /^\/privacy$/];

// Only these hosts may show the site. Vercel's extra addresses (they carry the team name) get a plain 404.
const HOSTS = new Set(["horsegpt.com", "www.horsegpt.com", "horsegpt-web.vercel.app", "localhost"]);

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  if (!HOSTS.has(host)) return new NextResponse("Not found", { status: 404 });
  const path = request.nextUrl.pathname;
  if (OPEN.some((r) => r.test(path))) return NextResponse.next();
  const to = request.nextUrl.clone();
  to.pathname = "/";
  to.search = "";
  return NextResponse.redirect(to);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|logo-|apple-touch-icon|manifest|robots).*)"],
};
