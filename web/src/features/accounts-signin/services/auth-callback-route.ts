import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "../domain/safe-next";
import { oauthFailure } from "../domain/providers";

// Email links (password reset) and Google/Apple sign-in land here with a one-time code; we swap it for a session, then go on.
export async function authCallbackRoute(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "/chat");
  const to = url.clone();
  to.search = "";
  const refused = oauthFailure(url.searchParams);
  if (refused) {
    to.pathname = "/sign-in";
    to.searchParams.set("oauth", refused);
    return NextResponse.redirect(to);
  }
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) {
      to.pathname = next.split("?")[0] ?? "/";
      return NextResponse.redirect(to);
    }
  }
  to.pathname = "/forgot-password";
  to.searchParams.set("expired", "1");
  return NextResponse.redirect(to);
}
