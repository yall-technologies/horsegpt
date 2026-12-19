"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { setChildTraining } from "../services/set-child-training";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function setTrainingAction(f: FormData) {
  if (!(await getMe())) return;
  const child = String(f.get("child") ?? "");
  if (!UUID.test(child)) return;
  await setChildTraining(child, f.get("yes") === "yes");
  revalidatePath("/parent/kids");
}
