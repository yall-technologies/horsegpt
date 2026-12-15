"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type FormState = { error?: string; fields?: Record<string, string> };

// Only same-site paths are allowed after sign-in (blocks "//evil.com" and "/\\evil.com" tricks).
function safeNext(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  if (!s.startsWith("/") || s.includes("\\") || /[\u0000-\u001f]/.test(s)) return "/chat";
  try {
    const u = new URL(s, "http://horsegpt.local");
    return u.origin === "http://horsegpt.local" ? u.pathname + u.search + u.hash : "/chat";
  } catch {
    return "/chat";
  }
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Type your email and password.", fields: { email } };
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { error: "That email and password don't match a member. Check them and try again.", fields: { email } };
  redirect(safeNext(form.get("next")));
}

export async function signOut() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/");
}
