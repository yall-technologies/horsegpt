"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";

export async function signOut() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/");
}
