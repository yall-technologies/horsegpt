"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";
import { tagPage, tagToken } from "../domain/tag-view";

/** Opens the tag page of the horse with this exact chip number. */
export async function findChip(_: StoryState, form: FormData): Promise<StoryState> {
  const typed = String(form.get("chip") ?? "").trim().slice(0, TEXT.number);
  if (!typed) return { ok: false, message: "Type the chip number." };
  const { data, error } = await (await supabaseServer()).rpc("horse_by_chip", { p_number: typed });
  if (error?.message.includes("HG_LIMIT")) return { ok: false, message: "You've looked up all the chips you can today. Try again tomorrow." };
  if (error) return { ok: false, message: "The lookup didn't work. Check your signal and try again." };
  const token = tagToken(data);
  if (token) redirect(tagPage(token));
  return { ok: false, message: "No horse with a tag switched on has that chip number. Check the number, then ask the chip's own registry." };
}
