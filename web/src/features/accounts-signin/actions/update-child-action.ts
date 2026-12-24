"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { said } from "../domain/parent-data-shared";
import type { ChildState } from "./add-child-action";

const NAME_MAX = 60;

/** A parent fixes a child's name. Their rider page keeps showing initials. The database checks it is their child. */
export async function updateChildAction(_: ChildState, f: FormData): Promise<ChildState> {
  const [first, last] = ["first", "last"].map((k) => String(f.get(k) ?? "").trim().slice(0, NAME_MAX));
  if (!first || !last) return { error: "Add your child's first and last name." };
  const { error } = await (await supabaseServer()).rpc("guardian_update_child", {
    p_child: String(f.get("child") ?? ""), p_first: first, p_last: last,
  });
  if (error) return { error: said(error, "That didn't save. Try again.") };
  revalidatePath("/parent/kids");
  return { done: "Saved." };
}
