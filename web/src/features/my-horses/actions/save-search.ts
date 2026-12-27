"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import { listRefused } from "../domain/horse-list";
import type { StoryState } from "../domain/milestone";

export async function saveSearch(_: StoryState, form: FormData): Promise<StoryState> {
  const find = String(form.get("find") ?? "").replace(/\s+/g, " ").trim().slice(0, TEXT.search);
  if (!find) return { ok: false, message: "Search for something first." };
  const { error } = await (await supabaseServer()).from("horse_lists").insert({ kind: "search", name: find.slice(0, TEXT.groupName), find });
  if (error) return { ok: false, message: listRefused(error.message, "search") };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Search saved. It's on your Horses page." };
}
