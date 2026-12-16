import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Keeps the sign-in session fresh and sends signed-out visitors to the sign-in page.
const PUBLIC = [/^\/$/, /^\/sign-in/, /^\/forgot-password$/, /^\/auth\/callback$/, /^\/join\//, /^\/offline$/, /^\/help$/, /^\/privacy$/, /^\/\.well-known\//, /^\/sw\.js$/];

export async function proxy(request: NextRequest) {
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
  const { data } = await sb.auth.getUser();
  const path = request.nextUrl.pathname;
  if (!data.user && !PUBLIC.some((r) => r.test(path)) && !path.startsWith("/api/")) {
    const to = request.nextUrl.clone();
    to.pathname = "/sign-in";
    to.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(to);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|logo-|apple-touch-icon|manifest|robots|sw\\.js|\\.well-known/).*)"],
};
