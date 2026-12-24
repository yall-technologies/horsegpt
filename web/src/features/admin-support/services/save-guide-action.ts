"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";

const SLUG_MAX = 80;
const slugOf = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, SLUG_MAX).replace(/^-+|-+$/g, "");

/** Adds or changes a guide. "Show it" and "Keep it hidden" are the two buttons. */
export async function saveGuideAction(_: FormState, f: FormData): Promise<FormState> {
  const said = await adminReason(f);
  if ("error" in said) return { error: said.error };
  const word = (k: string) => String(f.get(k) ?? "").trim();
  const screen = word("screen");
  if (screen && !/^\/[^ ]*$/.test(screen)) return { error: "A screen starts with a slash, like /barn/feed." };
  const { error } = await (await supabaseServer()).rpc("admin_save_guide", {
    p_id: word("id") || null, p_slug: slugOf(word("title")), p_title: word("title"), p_body: word("body"),
    p_area: word("area").toLowerCase().replace(/[^a-z0-9]+/g, "_"), p_screen: screen, p_sort: Number(word("sort")) || 0,
    p_published: f.get("action") === "show", p_reason: said.reason,
  });
  if (error?.code === "23505") return { error: "Another guide has that title. Pick a different one." };
  if (error) return { error: "It wasn't saved. Check every box is filled in and try again." };
  revalidatePath("/support/guides", "layout");
  revalidatePath("/admin/guides");
  return { done: "Saved." };
}
