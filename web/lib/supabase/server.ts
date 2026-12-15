import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "@/lib/env";

// A Supabase client that acts as the signed-in person (their session cookie), never as a service key.
export async function supabaseServer() {
  const store = await cookies(); // read cookies first: every page using this is per-person, never prebuilt
  const { url, key } = supabaseConfig();
  return createServerClient(url, key, {
    db: { schema: "horsegpt" },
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
}

export type Me = {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  memberNo: number;
  isAdmin: boolean;
  setupDone: boolean;
};

// The signed-in member, or null (signed out, or signed in without an active HorseGPT account).
export async function getMe(): Promise<Me | null> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data: acc } = await sb
    .from("accounts")
    .select("first_name,last_name,member_no,status,setup_done_at")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!acc || acc.status !== "active") return null;
  const { data: admin } = await sb.from("admins").select("user_id").eq("user_id", auth.user.id).maybeSingle();
  return {
    userId: auth.user.id,
    email: auth.user.email ?? "",
    firstName: acc.first_name,
    lastName: acc.last_name,
    memberNo: acc.member_no,
    isAdmin: Boolean(admin),
    setupDone: Boolean(acc.setup_done_at),
  };
}
