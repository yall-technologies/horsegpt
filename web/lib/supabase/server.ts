import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { supabaseConfig } from "@/lib/env";

// A sign-in token sent as "Authorization: Bearer <token>" (used by scripts/answer-test.mjs on /api/*).
// Only used when there is no session cookie. Supabase checks the token itself; row security sees that person.
async function bearerToken(store: Awaited<ReturnType<typeof cookies>>): Promise<string | null> {
  if (store.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"))) return null;
  const m = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec((await headers()).get("authorization") ?? "");
  return m && m[1].length <= 8192 ? m[1] : null;
}

// A Supabase client that acts as the signed-in person (their session cookie or bearer token), never as a service key.
export async function supabaseServer() {
  return (await clientAndToken()).sb;
}

async function clientAndToken() {
  const store = await cookies(); // read cookies first: every page using this is per-person, never prebuilt
  const token = await bearerToken(store);
  const { url, key } = supabaseConfig();
  const sb = createServerClient(url, key, {
    db: { schema: "horsegpt" },
    ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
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
export async function getMe(): Promise<Me | null> {
  const { sb, token } = await clientAndToken();
  const { data: auth } = token ? await sb.auth.getUser(token) : await sb.auth.getUser();
  if (!auth.user) return null;
  const { data: acc } = await sb
    .from("accounts")
    .select("first_name,last_name,member_no,public_handle,status,setup_done_at,plan_code")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!acc || acc.status !== "active") return null;
  const { data: admin } = await sb.from("admins").select("user_id").eq("user_id", auth.user.id).maybeSingle();
  return {
    userId: auth.user.id,
    email: auth.user.email ?? "",
    phone: auth.user.phone ?? "",
    firstName: acc.first_name,
    lastName: acc.last_name,
    memberNo: acc.member_no,
    handle: acc.public_handle,
    isAdmin: Boolean(admin),
    setupDone: Boolean(acc.setup_done_at),
    planCode: (acc as { plan_code?: string | null }).plan_code ?? null,
  };
}
