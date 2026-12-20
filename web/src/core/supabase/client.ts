"use client";
import { createBrowserClient } from "@supabase/ssr";
import { authCookieOptions, requestHost } from "./cookie-options";

export function supabaseBrowser() {
  const host = typeof window === "undefined" ? "" : requestHost(window.location.hostname);
  const cookieOptions = authCookieOptions(host);
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { db: { schema: "horsegpt" }, ...(cookieOptions ? { cookieOptions } : {}) },
  );
}
