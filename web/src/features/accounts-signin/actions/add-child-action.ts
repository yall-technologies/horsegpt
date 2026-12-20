"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { addChild } from "../services/add-child";

const BARE_60 = 60;
export type ChildState = { error?: string; done?: string };

export async function addChildAction(_: ChildState, f: FormData): Promise<ChildState> {
  if (!(await getMe())) return { error: "Sign in again, then add your child." };
  const first = String(f.get("first") ?? "").trim().slice(0, BARE_60);
  const last = String(f.get("last") ?? "").trim().slice(0, BARE_60);
  const birth = String(f.get("birth") ?? "");
  if (!first || !last) return { error: "Add your child's first and last name." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return { error: "Add your child's birthday." };
  if (f.get("agree") !== "yes") return { error: "Tick the box to agree first." };
  const r = await addChild(first, last, birth, f.get("ai_training") === "yes");
  if (!r.ok) return { error: r.error };
  revalidatePath("/parent/kids");
  return { done: `${first} is added.` };
}
