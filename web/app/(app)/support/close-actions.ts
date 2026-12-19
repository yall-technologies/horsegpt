"use server";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { closeMyAccount } from "@features/accounts-signin/server";

export type CloseState = { error?: string };
export async function closeAccountAction(_: CloseState, f: FormData): Promise<CloseState> {
  if (!(await getMe())) return { error: "Sign in again, then try." };
  if (String(f.get("confirm") ?? "").trim().toUpperCase() !== "CLOSE") return { error: "Type CLOSE in the box to confirm." };
  const r = await closeMyAccount(String(f.get("reason") ?? "").trim().slice(0, 500) || null);
  if (!r.ok) return { error: r.error };
  redirect("/reactivate");
}
