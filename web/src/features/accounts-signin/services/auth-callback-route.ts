import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@core/supabase/server";
import { nextForHost } from "../domain/safe-next";
import { requestHost } from "@core/supabase/cookie-options";
import { SECURITY_PATH } from "../domain/account-care";
import { oauthFailure } from "../domain/providers";

// Email links (password reset) and Google/Apple sign-in land here with a one-time code; we swap it for a session, then go on.
export async function authCallbackRoute(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = nextForHost(requestHost(request.headers.get("host")), url.searchParams.get("next"));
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
  // A confirmed email change can land here without a code we can use (the first of two links, or another device). That page shows what is true now.
  if (next.split("?")[0] === SECURITY_PATH) {
    to.pathname = SECURITY_PATH;
    return NextResponse.redirect(to);
  }
  to.pathname = "/forgot-password";
  to.searchParams.set("expired", "1");
  return NextResponse.redirect(to);
}
