import "server-only";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { supabaseConfig } from "@core/config/env";
import { authCookieOptions, requestHost } from "./cookie-options";
import { deviceHeader } from "./device-header";

// A sign-in token sent as "Authorization: Bearer <token>" (used by scripts/answer-test.mjs on /api/*).
// Only used when there is no session cookie. Supabase checks the token itself; row security sees that person.
const BARE_8192 = 8192;
async function bearerToken(store: Awaited<ReturnType<typeof cookies>>): Promise<string | null> {
  if (store.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"))) return null;
  const m = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec((await headers()).get("authorization") ?? "");
  const token = m?.[1];
  return token && token.length <= BARE_8192 ? token : null;
}

// A Supabase client that acts as the signed-in person (their session cookie or bearer token), never as a service key.
export async function supabaseServer() {
  return (await clientAndToken()).sb;
}

async function clientAndToken() {
  const store = await cookies(); // read cookies first: every page using this is per-person, never prebuilt
  const token = await bearerToken(store);
  const { url, key } = supabaseConfig();
  const cookieOptions = authCookieOptions(requestHost((await headers()).get("host")));
  const sb = createServerClient(url, key, {
    db: { schema: "horsegpt" },
    ...(cookieOptions ? { cookieOptions } : {}),
    global: { headers: { ...deviceHeader((await headers()).get("user-agent")), ...(token ? { Authorization: `Bearer ${token}` } : {}) } },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, { ...options, ...cookieOptions });
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
  return { sb, token };
}

export type Me = {
  userId: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  memberNo: number;
  handle: string;
  isAdmin: boolean;
  setupDone: boolean;
  /** horsegpt.accounts.plan_code: a read-only copy of the member's plan (kept equal to billing_plan_of). Use my_plan() for the plan. */
  planCode: string | null;
};

// The signed-in member, or null (signed out, or signed in without an active HorseGPT account).
// Once per request (React cache): the layout and the page both ask. The token is checked locally with
// getClaims (signed with the project's public key) instead of a round trip to the sign-in server.
export const getMe = cache(async (): Promise<Me | null> => {
  const { sb, token } = await clientAndToken();
  const { data: c } = token ? await sb.auth.getClaims(token) : await sb.auth.getClaims();
  const claims = c?.claims;
  if (!claims?.sub) return null;
  const uid = claims.sub;
  const [{ data: acc }, { data: admin }] = await Promise.all([
    sb.from("accounts").select("first_name,last_name,member_no,public_handle,status,setup_done_at,plan_code").eq("user_id", uid).maybeSingle(),
    sb.from("admins").select("user_id").eq("user_id", uid).maybeSingle(),
  ]);
  if (!acc || acc.status !== "active") return null;
  return {
    userId: uid,
    email: (claims.email as string | undefined) ?? "",
    phone: (claims.phone as string | undefined) ?? "",
    firstName: acc.first_name,
    lastName: acc.last_name,
    memberNo: acc.member_no,
    handle: acc.public_handle,
    isAdmin: Boolean(admin),
    setupDone: Boolean(acc.setup_done_at),
    planCode: (acc as { plan_code?: string | null }).plan_code ?? null,
  };
});
