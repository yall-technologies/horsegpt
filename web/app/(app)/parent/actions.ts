"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@/lib/supabase/server";
import { addChild, setChildTraining } from "@/lib/data/parent";

export type ChildState = { error?: string; done?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function addChildAction(_: ChildState, f: FormData): Promise<ChildState> {
  if (!(await getMe())) return { error: "Sign in again, then add your child." };
  const first = String(f.get("first") ?? "").trim().slice(0, 60);
  const last = String(f.get("last") ?? "").trim().slice(0, 60);
  const birth = String(f.get("birth") ?? "");
  if (!first || !last) return { error: "Add your child's first and last name." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return { error: "Add your child's birthday." };
  if (f.get("agree") !== "yes") return { error: "Tick the box to agree first." };
  const r = await addChild(first, last, birth, f.get("ai_training") === "yes");
  if (!r.ok) return { error: r.error };
  revalidatePath("/parent/kids");
  return { done: `${first} is added.` };
}

export async function setTrainingAction(f: FormData) {
  if (!(await getMe())) return;
  const child = String(f.get("child") ?? "");
  if (!UUID.test(child)) return;
  await setChildTraining(child, f.get("yes") === "yes");
  revalidatePath("/parent/kids");
}
