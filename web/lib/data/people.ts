"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { isMissing } from "./safe";

export type AddPersonState = { error?: string; saved?: boolean; notOpen?: boolean };

const ROLES = ["owner", "co_owner", "breeder", "trainer", "rider", "agent", "manager", "vet", "farrier", "staff"];

// NEW (backend thread): horsegpt.people_add(p_target_kind text 'horse'|'profile', p_target text, p_name text, p_roles text[]).
// Claim and approval rules live in the backend; this only sends the request.
export async function addPerson(_: AddPersonState, form: FormData): Promise<AddPersonState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const kind = String(form.get("target_kind")) === "profile" ? "profile" : "horse";
  const target = String(form.get("target") ?? "").slice(0, 80);
  const name = String(form.get("name") ?? "").trim();
  const roles = form.getAll("roles").map(String).filter((r) => ROLES.includes(r));
  if (!name || name.length > 120) return { error: "Type the person's or business's name (up to 120 letters)." };
  if (roles.length === 0) return { error: "Pick at least one role." };
  const sb = await supabaseServer();
  try {
    const { error } = await sb.rpc("people_add", { p_target_kind: kind, p_target: target, p_name: name, p_roles: roles });
    if (error) return isMissing(error) ? { notOpen: true } : { error: "That didn't save. Try again." };
  } catch {
    return { error: "That didn't save. Check your signal and try again." };
  }
  revalidatePath(kind === "horse" ? `/horses/${target}` : `/profiles`);
  return { saved: true };
}
